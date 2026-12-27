# web-vocabulary Specification

## Purpose
The student's dictionary in the web client: the words with translations, and the terms with definitions of courses without a target language, grouped by lesson and, for terms without a lesson, by course, with search and paging; adding, importing a pasted list, editing and deleting both; practising the words by choosing the translation or typing the word, and what is learned; and the teacher's page of a student's dictionary: reading it, and adding, importing, editing and deleting the student's words and terms. In English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The student's dictionary list

`/student/vocabulary`, for students only, SHALL show the h1 "Dictionary" and the entries of `GET /api/student/vocabulary` (20 a page) in the order received, under a heading per lesson ("Other words" without one), each with word, translation, language pair, the sentence when present and a "From your teacher" badge on a teacher's entry, texts as sent; terms differ as R12 says. It SHALL have search and a URL-kept pager, and loading, empty, no-match and load-error states.

#### Scenario: web-vocabulary/R1-S1 Only a student reaches the page
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time
- **WHEN** each opens `/student/vocabulary`
- **THEN** each goes where the guard sends their role or to the login page, as for `/student`, and no vocabulary or course request is sent

#### Scenario: web-vocabulary/R1-S2 The entries are listed in the order received
- **GIVEN** a logged-in student with native language `ru` and three entries of an `en` course, two of the lesson "Food" and one of the lesson "Travel", in an order that is not alphabetical
- **WHEN** the student opens `/student/vocabulary`
- **THEN** exactly one list request is sent, with `page=0`, `size=20` and no `q`, the h1 is "Dictionary" and the count beside it is the response's `total`
- **AND** there is a level 2 heading "Food" and then "Travel", each followed by the course title as a muted line and by a table named by the heading, whose column headers are not visible
- **AND** the rows are in the order received, each with the word, the translation, the sentence when present and "English – Russian", and the buttons "Edit" and "Delete"

#### Scenario: web-vocabulary/R1-S3 Lessons with the same title and entries without a lesson
- **GIVEN** entries of two different lessons both titled "Food" in the courses "English B1" and "English A2", and two entries with `lesson` null
- **WHEN** the list is shown
- **THEN** there are two groups headed "Food", told apart by the course line under each, and a last group headed "Other words" with no course line
- **AND** when every entry of the page has `lesson` null, the one group still has the heading "Other words"

#### Scenario: web-vocabulary/R1-S4 Missing sentence, course and lesson leave nothing in their place
- **GIVEN** an entry with `context`, `course` and `lesson` null
- **WHEN** the list is shown
- **THEN** its row is in the group "Other words" with the word, the translation and the language pair, and with no sentence, no course line, no placeholder and no "null"

#### Scenario: web-vocabulary/R1-S5 A group cut by a page border repeats its heading
- **GIVEN** 21 entries of which the 20th and the 21st belong to the lesson "Travel"
- **WHEN** the student opens page 1 and then page 2
- **THEN** each page has the heading "Travel" with its course line over its own rows, and no "continued" text

#### Scenario: web-vocabulary/R1-S6 Each part carries its language and is shown as sent
- **GIVEN** an entry from `en` to `ru` ("  apple ", "яблоко", a sentence with a line break), an entry from `ru` to `en` ("Ёлка", "fir tree") and an entry whose word is `<img src=x onerror=alert(1)>`
- **WHEN** the list is shown
- **THEN** the word and the sentence have `lang` equal to `sourceLanguage` and the translation `lang` equal to `translationLanguage`, each on its own element, and the lesson and course titles have no `lang`
- **AND** each text is in the page exactly as sent, "Ёлка" keeps its ё, the sentence keeps its line break, and the markup is shown as text with no element made from it

#### Scenario: web-vocabulary/R1-S7 A teacher's entry carries the badge
- **GIVEN** an entry with `addedBy` "TEACHER" and one with "STUDENT"
- **WHEN** the list is shown
- **THEN** only the first row has the neutral badge "From your teacher" with the `people` icon, hidden from assistive technology

#### Scenario: web-vocabulary/R1-S8 Long texts fit a phone screen
- **GIVEN** an entry with a 200-character word, a 500-character translation and a 1000-character sentence, all without spaces, another with the same lengths with spaces, and a teacher's badge on one of them
- **WHEN** `/student/vocabulary` is shown 360 CSS px wide in English and Russian
- **THEN** every text wraps and nothing is truncated, clamped or clipped, "Edit" and "Delete" are fully visible on their own line, and the page has no horizontal scroll

#### Scenario: web-vocabulary/R1-S9 The list reads in Russian
- **GIVEN** the UI language is `ru` and entries with and without a lesson, one added by the teacher
- **WHEN** the student opens `/student/vocabulary`
- **THEN** the h1 is «Словарь», the search field is labelled «Поиск по словарю», the last heading is «Другие слова», the pair reads «Английский – Русский», the badge reads «От учителя», the row buttons read «Изменить» and «Удалить» and the header button «Добавить слово»
- **AND** lesson titles, course titles and entry texts are unchanged

#### Scenario: web-vocabulary/R1-S10 Typing searches after a pause and Enter at once
- **GIVEN** the list is shown on `?page=3`
- **WHEN** the student types "  app " faster than 300 ms apart and pauses, and in a second run presses Enter before the pause passes
- **THEN** the field in the `search` landmark is named "Search the dictionary" and has `maxLength` 200
- **AND** exactly one list request is sent, with `q=app` and `page=0`, after 300 ms or at once on Enter, the URL is `?q=app` with no `page`, with no new history entry, and focus stays in the field
- **AND** pressing Enter with the text the URL already has sends no request

#### Scenario: web-vocabulary/R1-S11 The view is read from the URL and bad values are cleaned
- **GIVEN** `?q=app&page=2`, `?page=abc`, `?page=0`, `?q=%20%20`, and `?q=` of 199 letters followed by an emoji and more
- **WHEN** each is loaded
- **THEN** the first holds "app" in the field and requests `q=app` and `page=1`
- **AND** a bad `page` reads as page 1 and a blank `q` as none, and the URL is rewritten with replace and no error
- **AND** a long `q` is cut to at most 200 UTF-16 units without half of the emoji, and the URL is rewritten with replace

#### Scenario: web-vocabulary/R1-S12 The pager and Back and Forward
- **GIVEN** 45 entries, and in a second run 20
- **WHEN** the student opens the page, presses "Next page", then goes Back and Forward, also between two searches
- **THEN** with 45 there are pagers above and below the list reading "Page 1 of 3", with 20 there is none
- **AND** "Next page" pushes `?page=2` and keeps focus on a pager button (web-admin-teachers R6-S16), a pending search being cancelled
- **AND** Back and Forward restore the rows and the field of that URL, and the h1 does not take focus

#### Scenario: web-vocabulary/R1-S13 Old rows stay while loading and a late answer is ignored
- **GIVEN** the list is shown and the answers to two successive searches are held
- **WHEN** the second is answered first and then the first
- **THEN** until an answer the old rows stay and the list area has `aria-busy="true"`, then the rows of the second search are shown, and the late first answer changes nothing

#### Scenario: web-vocabulary/R1-S14 A page past the end goes to the last page
- **GIVEN** 45 entries
- **WHEN** the student opens `?page=9`
- **THEN** "Loading…" is shown and no empty or no-match text, the URL is replaced with `?page=3` and the last page is shown

#### Scenario: web-vocabulary/R1-S15 Loading
- **GIVEN** the list response is held
- **WHEN** the student opens `/student/vocabulary`
- **THEN** the h1, the search field and "Loading…" are shown, with no table, no pager and no empty text

#### Scenario: web-vocabulary/R1-S16 An empty dictionary
- **GIVEN** the response has no items and `total` 0, with no search
- **WHEN** the page is shown
- **THEN** it reads "No words yet. Words you add, and words your teacher adds for you, appear here." (Russian «Слов пока нет. Здесь появятся слова, которые добавите вы или учитель.»), the search field and "Add word" stay, and there is no table and no pager

#### Scenario: web-vocabulary/R1-S17 A search with no match can be cleared
- **GIVEN** `?q=zzz&page=2` answered with no items and `total` 0
- **WHEN** the student presses "Clear search" under "No words match “zzz”."
- **THEN** before the press there is no table and no pager
- **AND** after it the field is empty and has focus, the URL has no `q` and no `page`, and page 1 is loaded

#### Scenario: web-vocabulary/R1-S18 A load error and Try again
- **GIVEN** the list request fails with a network error, a 500, a body without `items` and `total`, or a malformed entry, in separate runs
- **WHEN** the student opens the page and presses "Try again"
- **THEN** an alert "Your dictionary could not be loaded." and a secondary "Try again" are shown under the header, with no rows and never the empty text, and the search field stays
- **AND** while the retry is pending the button has `aria-disabled="true"` and keeps focus, and a press sends no second request
- **AND** a successful retry moves focus to the search field, unless the student moved it meanwhile, and a failed one keeps the alert and the button
- **AND** when a view change replaces the pressed "Try again" while the retry is pending and that load fails too, focus is on the new "Try again", unless the student moved it meanwhile

#### Scenario: web-vocabulary/R1-S19 Searches and pages are announced
- **GIVEN** the list is loaded and the status region is empty
- **WHEN** the student searches with 3 results, then with 1, then with none, and presses "Next page" in another run
- **THEN** the region reads "3 words found", "1 word found", "No words match the search" and "Page 2 of 3", once each, and nothing after the first load
- **AND** in Russian it reads «Найдено 3 слова», «Найдено 1 слово», «Найдено 5 слов» and «По запросу слов не найдено»

### Requirement: R2 A student adds a word by hand

The page SHALL offer "Add word", a dialog that sends `POST /api/student/vocabulary` with a course, the word, the translation and an optional sentence. It offers courses with no target language (term texts: R12) and courses whose target language differs from the student's native language. Without one, "Add word" SHALL be disabled, with a hint once the courses are read. The dialog SHALL show field errors under their fields and other refusals as a message, and keep the typed texts.

#### Scenario: web-vocabulary/R2-S1 Without a suitable course the button is disabled with a hint
- **GIVEN** a student with native language `ru` whose courses are, in separate runs: none, and one with target `ru`
- **WHEN** the page is shown
- **THEN** "Add word" is natively disabled and described by the visible hint "To add a word, you need a course with a target language other than your native language. Your teacher assigns courses." (Russian «Чтобы добавить слово, нужен курс, изучаемый язык которого отличается от вашего родного. Курсы назначает учитель.»)
- **AND** the list, search and row buttons work as usual

#### Scenario: web-vocabulary/R2-S2 While the courses load the button is disabled without a hint
- **GIVEN** the course response is held
- **WHEN** the page is shown
- **THEN** "Add word" is disabled and no hint and no course error is shown

#### Scenario: web-vocabulary/R2-S3 The courses fail to load
- **GIVEN** the course request fails while the list loads, and the retry answers, in separate runs, with a suitable course, with none, and with a failure
- **WHEN** the student presses "Try again" under "Your courses could not be loaded."
- **THEN** before the press "Add word" is disabled, the list is shown and no hint is shown
- **AND** with a suitable course the alert is gone and "Add word" is enabled and has focus
- **AND** with none the alert is gone, the hint of R2-S1 is shown, "Add word" stays disabled and the search field has focus
- **AND** after a successful retry focus moves only if the student did not move it meanwhile, and after a failed one the alert and the button stay

#### Scenario: web-vocabulary/R2-S4 The dialog offers the suitable courses
- **GIVEN** courses with targets `en` and the student's native language, and in a second run two suitable courses
- **WHEN** the student presses "Add word"
- **THEN** the dialog "Add a word" has, in this order, "Course", "Word or phrase", "Translation", "Sentence with the word (optional)", "Cancel" and "Add", with focus on "Course"
- **AND** the select offers only the suitable courses: the only one is preselected, and with two the placeholder "Choose a course…" is chosen
- **AND** the word and the sentence have `lang` equal to the chosen course's target language and the translation the student's native language
- **AND** the two one-line fields, the word and the translation, have `autocomplete="off"`, and none of the three text fields has `maxLength`

#### Scenario: web-vocabulary/R2-S5 Adding sends the texts as typed and names where the word went
- **GIVEN** the page on `?q=a&page=2`, the dialog filled with the course, "  apple ", "яблоко" and "An apple a day.", and the response held
- **WHEN** the student presses "Add" twice and Escape, and the response 201 then arrives
- **THEN** exactly one `POST` is sent with exactly `courseId`, `text` "  apple ", `translation` "яблоко" and `context` "An apple a day."
- **AND** meanwhile "Add" is disabled with `aria-busy="true"` and reads "Adding…", "Cancel" is disabled and the dialog stays open
- **AND** then the dialog closes, focus is on "Add word", a status message reads "“  apple ” added. You can find it under “Other words”.", the list is read again and `q` and `page` are kept

#### Scenario: web-vocabulary/R2-S6 Field errors stand under their fields
- **GIVEN** a dialog with no course chosen and empty fields, and in a second run a 201-character word and a 1001-character sentence
- **WHEN** the student presses "Add" and the backend answers 400 with field errors
- **THEN** the request is sent with no check in the browser, with no `courseId` when none is chosen
- **AND** each field has `aria-invalid="true"` with its message as the description ("Choose a course." for a missing course), focus is on the topmost of them, there is no form-level message and the texts stay
- **AND** editing a field removes its error only

#### Scenario: web-vocabulary/R2-S7 A duplicate
- **GIVEN** the filled dialog
- **WHEN** the backend answers 409 `DUPLICATE_ENTRY`
- **THEN** an alert "This word is already in the dictionary." stands above the dialog's buttons, the dialog and the texts stay and focus is on "Add"

#### Scenario: web-vocabulary/R2-S8 The dictionary is full
- **GIVEN** the filled dialog
- **WHEN** the backend answers 409 `VOCABULARY_LIMIT_REACHED`
- **THEN** the alert reads "The dictionary is full. Delete words you no longer need, then try again.", the texts stay and focus is on "Add"

#### Scenario: web-vocabulary/R2-S9 The course gives no translation
- **GIVEN** the filled dialog, and courses that are read again with, in separate runs: the chosen course still suitable, only another suitable course, no suitable course, and a failure
- **WHEN** the backend answers 409 `TRANSLATION_NOT_APPLICABLE`
- **THEN** the courses are read again, the dialog and the texts stay and an alert reads "Words cannot be added for this course. It needs a target language other than the native language."
- **AND** when the chosen course is still offered it stays chosen, "Add" stays and has focus
- **AND** when it is no longer offered the choice is cleared and focus is on "Course"
- **AND** with no suitable course "Add" is removed, focus is on "Cancel", and "Cancel" closes the dialog with focus on the search field
- **AND** when the read fails the courses and the choice are as before, no second alert is shown and focus is on "Add"

#### Scenario: web-vocabulary/R2-S10 The course is no longer available
- **GIVEN** the filled dialog, and courses that are read again with, in separate runs: another suitable course, no suitable course, and a failure
- **WHEN** the backend answers 404
- **THEN** the courses are read again, the dialog and the texts stay, the course choice is cleared and an alert reads "This course is no longer available."
- **AND** with another course the select offers it and "Course" has focus
- **AND** with no suitable course "Add" is removed, the alert stays, focus is on "Cancel", and "Cancel" closes the dialog with focus on the search field
- **AND** when the read fails the select offers the courses as before, no second alert is shown and focus is on "Course"

#### Scenario: web-vocabulary/R2-S11 A network or server failure
- **GIVEN** the filled dialog
- **WHEN** the request fails with a network error, and in a second run with a 500
- **THEN** the translated error alert of the failure (generic for the network error, the server error text for the 500) stands above the buttons, the texts and the choice stay, focus is on "Add", and pressing it again sends the request again

#### Scenario: web-vocabulary/R2-S12 An idle dialog is dismissed without a question
- **GIVEN** the dialog with typed texts
- **WHEN** the student presses Escape, "Cancel" or the close button, in separate runs
- **THEN** the dialog closes with no "Discard changes?" question, no request is sent, focus is on "Add word", and a reopened dialog is empty

#### Scenario: web-vocabulary/R2-S13 The add dialog reads in Russian
- **GIVEN** the UI language is `ru`
- **WHEN** the dialog is opened, sent with a duplicate, and in a second run accepted
- **THEN** it reads «Новое слово», «Курс», «Слово или выражение», «Перевод», «Предложение с этим словом (необязательно)», «Отмена», «Добавить», «Добавление…» and «Это слово уже есть в словаре.»
- **AND** the success message reads «Добавлено: «apple». Ищите в разделе «Другие слова».»

#### Scenario: web-vocabulary/R2-S14 The list is slow or fails to load after an add
- **GIVEN** the filled add dialog over a list with rows, and in a second run over an empty dictionary, with the list request that follows the add held
- **WHEN** the response 201 arrives, and the held list request then fails
- **THEN** while it is held the success message is shown and the rows stay, and with no row "Loading…" is shown and no empty or no-match text
- **AND** after the failure the rows and the count stay as before, with the alert "Your dictionary could not be loaded." and "Try again" under the header, and with no row there is only the alert, with no empty text and no "Loading…"
- **AND** the success message stays, and a successful "Try again" shows the list with the added word as received

#### Scenario: web-vocabulary/R2-S15 Both reads fail
- **GIVEN** the list request and the course request both fail
- **WHEN** the student opens the page and, in separate runs, presses the first and the second "Try again", each answered with success and a suitable course
- **THEN** before the press there are two alerts under the header, "Your dictionary could not be loaded." and then "Your courses could not be loaded.", each with its own "Try again"
- **AND** the first button sends only the list request and moves focus to the search field, and the courses alert stays
- **AND** the second sends only the course request and moves focus to "Add word", and the list alert stays

### Requirement: R3 A student edits and deletes words

Each entry, also a teacher-added one, SHALL have "Edit" and "Delete". Edit is a dialog for the word, translation and sentence (terms: R12), with course, lesson and a word's languages read-only, sending only changed fields with `PATCH /api/student/vocabulary/{id}`. Delete SHALL ask for confirmation first. A gone entry (404) SHALL be reported and the list read again. One success or gone message SHALL show at a time, until the view changes or a dialog opens. Focus SHALL never fall to the body.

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

#### Scenario: web-vocabulary/R3-S18 An answer that removes the focused row keeps the focus on the page
- **GIVEN** the list is shown and the next list request is held, in separate runs: after a search, the student pressed a row's "Edit" and then "Cancel"; with no dialog, the focus is on a row button and the student goes Back; the focus is on a row button and the view change will fail; after a delete, the focus is on the next row's "Edit"; the focus is on "Clear search" under a no-match text and the student goes Back; the focus is on "Clear search" under a no-match text and a re-read of the same view will fail; after the second of these, the student moved the focus to a link outside the list
- **WHEN** the answer arrives without that row, or with rows in place of the no-match text, or the view change fails and the rows are dropped, or the re-read fails and the alert takes the place of the no-match text
- **THEN** focus is on the search field and not on `<body>`, also when the failed load shows "Try again"
- **AND** in the last run the focus stays on the link

### Requirement: R6 A student starts a practice session

`/student/vocabulary/practice`, for students only, SHALL show the h1 "Practice", a way back to the dictionary, a choice of mode ("Choose the translation" or "Type the word"), a select of the language pair when there is more than one, and "Start", with loading, load-error, no-words and all-learned states. The dictionary page SHALL have a "Practise" button that opens it, disabled with nothing to practise, absent as R12 says. "Dictionary" SHALL stay the current navigation item on the route.

#### Scenario: web-vocabulary/R6-S1 Only a student reaches the practice page
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time
- **WHEN** each opens `/student/vocabulary/practice`
- **THEN** each goes where the guard sends their role or to the login page, as for `/student`, and no practice request is sent

#### Scenario: web-vocabulary/R6-S2 Practise opens the practice page
- **GIVEN** a student whose dictionary has words
- **WHEN** the student activates "Practise" on `/student/vocabulary`
- **THEN** "Practise" (Russian «Тренировка») is a quiet link with the `play` icon before "Add word" in the header, and `/student/vocabulary/practice` opens without a page reload with its h1 "Practice" focused
- **AND** the page has the back link "Back: Dictionary" at 64rem and wider, and below it the title bar with a back button and the parent "Dictionary", each leading to `/student/vocabulary`

#### Scenario: web-vocabulary/R6-S3 Practise is disabled for an empty dictionary
- **GIVEN** the list answers `total` 0 with no search, in separate runs with a suitable course with a target language and with no course, in `en` and `ru`
- **WHEN** the dictionary page is shown
- **THEN** "Practise" is a natively disabled quiet button and is not in the Tab order
- **AND** with a suitable course it is described by the visible hint "Add a word to start practising." (Russian «Чтобы начать тренировку, добавьте слово.»)
- **AND** with none only the "Add word" hint of R2-S1 is shown and no second hint
- **AND** the practising hint shows only when "Add word" is enabled: not while the courses load or after they failed

#### Scenario: web-vocabulary/R6-S4 Practise while the number of words is not the whole
- **GIVEN** the dictionary page, in separate runs: the first list request held; it failed; `?q=a` in the URL with the request held, failed, or answered with `total` 0; one entry that the student then deletes; and a search answered with `total` 0 that the student clears, with the unsearched request held
- **AND** in every run the student is one of words only (R12-S1)
- **WHEN** the header is shown
- **THEN** with no search and nothing loaded "Practise" is disabled with no hint about practising
- **AND** while a search is active it is enabled, and no other request is sent to decide it, where a search is active means that the shown `total` is that of a search
- **AND** so after the clearing it stays enabled, with no hint, until the unsearched answer arrives
- **AND** after the only entry is deleted and the list is read again it is disabled

#### Scenario: web-vocabulary/R6-S5 Dictionary stays current on the practice page
- **GIVEN** a logged-in student on `/student/vocabulary/practice`, at 64rem and wider and in a second run at 360 CSS px
- **WHEN** the rail is shown, or the "More" menu is opened
- **THEN** "Dictionary" has `aria-current="page"` and no other role link and not the Profile button has it
- **AND** at 360 CSS px "More" has `aria-current="page"` too

#### Scenario: web-vocabulary/R6-S6 The start view offers the modes and the pairs
- **GIVEN** a practice response with the pairs `en`-`ru` (12 words, 3 learned) and `ru`-`en` (1 word, 0 learned) and the default pair `en`-`ru`, and in a second run one pair only
- **WHEN** the student opens the page
- **THEN** exactly one request is sent, `GET /api/student/vocabulary/practice` with `mode=TYPE` and no languages
- **AND** the radios "Choose the translation" (selected) and "Type the word" stand in a group named "Mode", with a primary "Start"
- **AND** with two pairs a select "Languages" above them has `en`-`ru` chosen and the options "English – Russian (12 words, 3 learned)" and "Russian – English (1 word, 0 learned)", and with one pair there is no select

#### Scenario: web-vocabulary/R6-S7 Start loads a batch of the chosen mode and pair
- **GIVEN** the start view with two pairs, the second pair chosen, and the batch response held
- **WHEN** the student presses "Start" twice, with "Choose the translation" and in a second run with "Type the word"
- **THEN** one request is sent with the chosen `mode` and both languages of the chosen pair
- **AND** focus moves to the h1, and meanwhile "Start" reads "Loading…", is natively `disabled` and has `aria-busy="true"`, and the mode radios and the select are disabled
- **AND** when the response arrives the first task of it is shown

#### Scenario: web-vocabulary/R6-S8 A dictionary with no words
- **GIVEN** a response with `pairs` `[]`, in `en` and in `ru`
- **WHEN** the page is shown
- **THEN** it reads "No words to practise yet." (Russian «Пока нет слов для тренировки.») with the link "Open the dictionary" (Russian «Открыть словарь») to `/student/vocabulary`
- **AND** there is no mode choice, no select and no "Start"

#### Scenario: web-vocabulary/R6-S9 A fully learned pair
- **GIVEN** a response whose default pair has `learned` equal to `total` and a second pair that has not, and in a second run that pair alone
- **WHEN** the page is shown, and then the other pair is chosen
- **THEN** first it reads "All words learned." (Russian «Все слова выучены.») instead of the mode choice and "Start", and the select stays
- **AND** choosing the other pair shows the mode choice and "Start" with no new request
- **AND** with the one learned pair only the sentence is shown, with no select

#### Scenario: web-vocabulary/R6-S10 Too few different translations for a choice
- **GIVEN** the start view with "Choose the translation" selected, and a batch request that answers 409 `NOT_ENOUGH_ENTRIES`
- **WHEN** the student presses "Start"
- **THEN** "Choose the translation" is disabled and described by the visible hint "Add at least 4 words with different translations." (Russian «Добавьте не меньше 4 слов с разными переводами.»)
- **AND** "Type the word" is selected and has focus, and "Start" then loads a `TYPE` batch
- **AND** choosing another pair enables "Choose the translation" again and removes the hint

#### Scenario: web-vocabulary/R6-S11 The page fails to load
- **GIVEN** the first request is held and then fails with a network error, a 500 or a body that is not a practice batch, in separate runs
- **WHEN** the student opens the page and presses "Try again"
- **THEN** "Loading…" is shown while held, and then the alert "Your practice could not be loaded." (Russian «Не удалось загрузить тренировку.») with a secondary "Try again", and no form
- **AND** while the retry is pending the button has `aria-disabled="true"`, keeps focus and sends no second request
- **AND** a successful retry shows the start view and focuses the h1, and a failed one keeps the alert and the button

#### Scenario: web-vocabulary/R6-S12 Start fails
- **GIVEN** the start view, and a batch request that fails with a network error, a 500, a 403 or a body that is not a batch, in separate runs
- **WHEN** the student presses "Start"
- **THEN** the form and its choices stay, with the translated error alert of the failure and "Try again" under it, and focus is on "Start"
- **AND** "Try again" sends the same request; meanwhile focus is on the h1, "Try again" reads "Loading…", natively `disabled` with `aria-busy="true"`, and "Start", the radios and the select are disabled
- **AND** success shows the first task, and another failure keeps the alert and puts focus on "Try again"
- **AND** changing the mode or the pair removes the alert

#### Scenario: web-vocabulary/R6-S13 A started batch has no tasks
- **GIVEN** the start view, and a batch response with `tasks` `[]` whose `pairs` show the chosen pair fully learned
- **WHEN** the student presses "Start"
- **THEN** the start view shows that response: "All words learned." for the chosen pair, or the state of R6-S8 when `pairs` is `[]`, and focus is on the h1
- **AND** in a second run, where `pairs` lacks the chosen pair but has others, the first pair of the response is selected with its numbers, with no error, and focus is on the h1

#### Scenario: web-vocabulary/R6-S14 The start view fits a phone
- **GIVEN** two pairs and the hint of R6-S10, in `en` and `ru`
- **WHEN** the page is shown 360 CSS px wide
- **THEN** nothing is clipped or truncated and the page has no horizontal scroll, and "Start" is reachable above the tab bar

### Requirement: R7 A student answers one task at a time

A session SHALL be one batch, shown one numbered task at a time: the word with four translations to choose from, or the translation with a field for the word. Answers SHALL go to `POST /api/student/vocabulary/{id}/practice` as given, and the result SHALL be shown as icon and text and announced. The student SHALL be able to answer by keyboard, retry a failed answer and end the session at any time. A repeat of a held Enter or Space SHALL do nothing on the page. Focus SHALL never fall to the body.

#### Scenario: web-vocabulary/R7-S1 A choose-the-translation task
- **GIVEN** a `CHOOSE` batch of 10 for `en`-`ru`
- **WHEN** the first task is shown
- **THEN** it shows "1 of 10", the word as sent with `lang="en"`, four buttons with the options as sent and in order, each with `lang="ru"`, and a quiet "End session"
- **AND** focus is on the group of options, which is named by the word and described by the progress line
- **AND** on a device that can hover each option shows its digit 1-4, hidden from assistive technology, and on one that cannot, no digit is shown

#### Scenario: web-vocabulary/R7-S2 A type-the-word task
- **GIVEN** a `TYPE` batch of 10 for `en`-`ru`
- **WHEN** the first task is shown
- **THEN** it shows "1 of 10", the translation with `lang="ru"`, an input labelled "Your answer" with `lang="en"`, `autocomplete="off"`, `autocapitalize="off"`, `autocorrect="off"` and `spellcheck="false"`, a primary "Check" and "End session"
- **AND** focus is in the input, which is described by the translation and the progress line

#### Scenario: web-vocabulary/R7-S3 Choosing an option sends it once
- **GIVEN** a `CHOOSE` task with the response held
- **WHEN** the student presses an option twice, or holds Enter on it
- **THEN** one request is sent to the task's entry with exactly `{"mode":"CHOOSE","answer":"<the option as sent>"}`
- **AND** focus moves to the group of options, and meanwhile that option reads "Checking…" at the same width, natively `disabled` with `aria-busy="true"`, and the other three have `aria-disabled="true"`

#### Scenario: web-vocabulary/R7-S4 Feedback for a chosen translation
- **GIVEN** a `CHOOSE` task, answered in separate runs: right; wrong; wrong with an `expected` that is none of the four options
- **WHEN** the response arrives
- **THEN** the options are a list and no longer buttons, the chosen one marked with the right or wrong icon and a visually hidden "Your answer", and no other option is marked
- **AND** under it stand the result as icon and text ("Correct" or "Not correct") and "Expected: <expected>" with the expected text in `lang="ru"`, inside a `role="status"` region that was on the page before the answer
- **AND** the word and the options keep their places, and focus is on a primary "Next"

#### Scenario: web-vocabulary/R7-S5 A typed answer is sent as typed
- **GIVEN** a `TYPE` task with the response held, and the typed value "  Ёлка " in a `ru`-`en` batch
- **WHEN** the student presses Enter twice
- **THEN** one request is sent with exactly `{"mode":"TYPE","answer":"  Ёлка "}`
- **AND** focus is in the input, and meanwhile the input is read-only and "Check" reads "Checking…" at the same width, natively `disabled` with `aria-busy="true"`
- **AND** then the input stays read-only with the value, the result and "Expected: <expected>" (in the pair's source `lang`) are shown and announced as in R7-S4, and focus is on "Next"

#### Scenario: web-vocabulary/R7-S6 A held Enter does not skip the feedback
- **GIVEN** a `TYPE` task, answered with Enter held down so that the key repeats
- **WHEN** the response arrives and focus moves to "Next"
- **THEN** the repeated key presses nothing: the feedback stays until a new press of Enter, Space or "Next"
- **AND** in a second run a held Space on "Next" presses it no more than a single press would

#### Scenario: web-vocabulary/R7-S7 An answer that cannot be sent
- **GIVEN** a `TYPE` task, in separate runs: the input empty; only white space; an answer the backend refuses with 400 on `answer` with `TOO_LONG`
- **WHEN** the student presses "Check"
- **THEN** for the first two no request is sent and the field error "Type the word." (Russian «Напишите слово.») is shown, and for the third the field error of the code
- **AND** in each the input has `aria-invalid="true"`, is described by the error, keeps its value and has focus

#### Scenario: web-vocabulary/R7-S8 A word just learned is named
- **GIVEN** a task in either mode
- **WHEN** the response has `learned` true, and in a second run false
- **THEN** in the first run the feedback has a success badge "Learned!" (Russian «Выучено!»), and in the second it has none

#### Scenario: web-vocabulary/R7-S9 Next shows the next task
- **GIVEN** the feedback of task 1 of 10, in each mode
- **WHEN** the student presses "Next"
- **THEN** task 2 is shown as "2 of 10" with no result and an empty input, and focus is on its group of options or in its input

#### Scenario: web-vocabulary/R7-S10 Keys 1 to 4 pick an option only inside the question
- **GIVEN** a `CHOOSE` task
- **WHEN** the student presses "3" with focus on the group or on an option
- **THEN** the third option is sent
- **AND** nothing is sent by a digit with focus elsewhere ("End session", the Profile menu), with Ctrl, Meta or Alt held, by a repeated key, while a request runs, or in the feedback; in `TYPE` digits are only typed
- **AND** Tab reaches the options in order, and Enter and Space press them

#### Scenario: web-vocabulary/R7-S11 A network or server failure can be retried
- **GIVEN** a task in either mode, and an answer that fails with a network error, a 500 or a 200 that is not a result (no `correct` or no `expected`), in separate runs
- **WHEN** the failure arrives
- **THEN** the translated error alert of the failure and "Try again" are under the answer, the answer is kept, the options are `aria-disabled="true"` or the input is read-only with "Check" `disabled`, and focus is on "Try again"
- **AND** "Try again" sends the same entry, mode and answer; focus moves to the group of options or into the input, and while pending the button reads "Checking…", natively `disabled` with `aria-busy="true"`, and nothing more is sent
- **AND** a success shows the feedback with focus on "Next", and another failure keeps the alert and puts focus on "Try again"

#### Scenario: web-vocabulary/R7-S12 Another refusal shows the server text
- **GIVEN** an answer that is refused with a 403 `CSRF_INVALID`
- **WHEN** the response arrives
- **THEN** the alert shows the translated text of that code with "Try again", with the answer and focus as in R7-S11

#### Scenario: web-vocabulary/R7-S13 A deleted word is skipped with a line
- **GIVEN** task 2 of 10, whose entry was deleted elsewhere
- **WHEN** the answer gets 404
- **THEN** task 3 is shown as "3 of 10" with the neutral line "The previous word was deleted, so it was skipped." (Russian «Предыдущее слово удалено, поэтому пропущено.») above it, and focus as for a new task
- **AND** the line appears inside a `role="status"` region that was on the page before the answer
- **AND** the line is gone at the task after it, and the skipped task is not counted in the summary

#### Scenario: web-vocabulary/R7-S14 The last word was deleted
- **GIVEN** the last task of a batch after other answers, and in a second run a batch whose every task, one or several, answers 404
- **WHEN** the last answer gets 404
- **THEN** in the first run the summary is shown with the line of R7-S13 above its heading, its counts leave the task out, and the heading has focus
- **AND** in the second no summary is shown: the h1 gets focus before the question goes, the arrival request of R6-S6 is sent again with "Loading…" meanwhile, and then its start view is shown with the line and the h1 still focused, or, when the request fails, the load error of R6-S11
- **AND** in both the line appears in the `role="status"` region of R7-S13
- **AND** focus the person moved out of the question (the answer controls and "End session") while the answer was on its way stays where they put it: neither run moves it to the heading or the h1

#### Scenario: web-vocabulary/R7-S15 A choice is no longer possible during a session
- **GIVEN** a `CHOOSE` task
- **WHEN** its answer gets 409 `NOT_ENOUGH_ENTRIES`
- **THEN** the start view is shown with the same pair and no new request, "Choose the translation" disabled with the hint of R6-S10, and "Type the word" selected and focused

#### Scenario: web-vocabulary/R7-S16 End session
- **GIVEN** a session with no answer, with only a skipped task and no answer, with two answers on a question, and with two answers on the second feedback, in separate runs
- **WHEN** the student presses "End session"
- **THEN** no confirmation is asked and no request is sent
- **AND** with no answer the start view is shown with the same pair and mode and the h1 focused
- **AND** with answers the summary of the two answered tasks is shown, its heading focused

#### Scenario: web-vocabulary/R7-S17 End session while an answer is on its way
- **GIVEN** an answer whose response is held, on the first task and in a second run after one answered task
- **WHEN** the student presses "End session", and the response then arrives
- **THEN** "End session" works while the request runs: the start view in the first run, the summary of the one answered task in the second
- **AND** the request is not aborted, and its late response changes nothing on the page and moves no focus
- **AND** in a third run the student presses "Start" again after the first run and is served the same entry: the late response changes nothing in the new session, and before "Start" focus was on the h1

#### Scenario: web-vocabulary/R7-S18 Leaving in the middle
- **GIVEN** a session with answers given, with one more response held in a second run
- **WHEN** the student follows a navigation link, presses Back or reloads, and later opens the page again; and in a third run an answer gets 401 and the student signs in again
- **THEN** nothing asks for confirmation and no request is aborted or repeated
- **AND** the page opens at the start view, after the sign-in too

#### Scenario: web-vocabulary/R7-S19 A language switch keeps the session
- **GIVEN** the feedback of task 3, and in other runs a question with a typed value and a shown error alert, in `en`
- **WHEN** the student chooses "Русский"
- **THEN** the same task, answer and result are shown and no request is sent, with "3 из 10", "Проверить", "Дальше", "Закончить", "Правильный ответ: <expected>" and the page's own messages in Russian
- **AND** task texts and their `lang` are unchanged

#### Scenario: web-vocabulary/R7-S20 A task with long texts fits a phone
- **GIVEN** a 200-character word and a 500-character option, with and without spaces
- **WHEN** the question and the feedback of both modes are shown 360 CSS px wide in `en` and `ru`
- **THEN** the options are in one column, every text wraps with nothing truncated or clipped, "Check" and "Next" are full width, and there is no horizontal page scroll

#### Scenario: web-vocabulary/R7-S21 A key held on Next or Start does not answer the next task
- **GIVEN** the feedback of a `TYPE` task with focus on "Next", and in a second run the `TYPE` start view with focus on "Start"
- **WHEN** Enter is held down so that it repeats, and the next task appears
- **THEN** the task is shown with focus in its empty input, the repeats send nothing and "Type the word." is not shown

#### Scenario: web-vocabulary/R7-S22 A key held on Try again sends one retry
- **GIVEN** a task in either mode with the retry of R7-S11, where every attempt fails at once
- **WHEN** Enter, and in a second run Space, is held down on "Try again" so that it repeats
- **THEN** no more than one retry request is sent

### Requirement: R8 A session ends with a summary

After the last task, or "End session", with at least one answer given, the page SHALL show how many answers of those given were right, the words learned in the session, the missed words with what was expected, "Practise again" (a new batch of the same mode and pair) and "Back to the dictionary".

#### Scenario: web-vocabulary/R8-S1 The summary lists the learned and the missed words
- **GIVEN** a session that answers, in this order, "apple" right with `learned` true, "pear" wrong, "plum" right, "fig" wrong, "map" right and "cup" right, in `CHOOSE` and in a second run in `TYPE`
- **WHEN** "Next" is pressed on the last task
- **THEN** the level 2 heading "4 of 6 correct" has focus
- **AND** under "Learned in this session" stands only "apple", and under "Missed words" "pear" then "fig"; "plum", "map" and "cup" are under neither
- **AND** each of the three stands with its translation, each with its `lang`, the word first in both modes
- **AND** then come a primary "Practise again" and a quiet link "Back to the dictionary"

#### Scenario: web-vocabulary/R8-S2 A list with nothing in it is left out
- **GIVEN** a session with every answer right and none learned, and in a second run every answer wrong
- **WHEN** the summary is shown
- **THEN** the first run has neither list and no list heading, and the second has only "Missed words"

#### Scenario: web-vocabulary/R8-S3 Practise again loads a new batch
- **GIVEN** the summary of a session, and the next batch held
- **WHEN** the student presses "Practise again" twice
- **THEN** one request is sent with the same mode and languages, focus moves to the summary heading, and the button reads "Loading…", natively `disabled` with `aria-busy="true"`
- **AND** then task 1 of the new batch is shown with no result of the old session, with focus as for a new task

#### Scenario: web-vocabulary/R8-S4 Practise again fails
- **GIVEN** the summary, and a batch request that fails with a network error or a 500
- **WHEN** the student presses "Practise again"
- **THEN** the summary stays with the translated error alert and "Try again" under its buttons, and focus is on "Practise again"
- **AND** "Try again" sends the same request; meanwhile focus is on the summary heading and "Try again" reads "Loading…", natively `disabled` with `aria-busy="true"`, and "Practise again" is disabled
- **AND** success shows the new batch, and another failure keeps the alert and puts focus on "Try again"

#### Scenario: web-vocabulary/R8-S5 Practise again has nothing to give
- **GIVEN** the summary, and a batch request answered, in separate runs, with `tasks` `[]` and the pair fully learned, and with 409 `NOT_ENOUGH_ENTRIES`
- **WHEN** the student presses "Practise again"
- **THEN** the start view is shown: in the first run with "All words learned." and focus on the h1, in the second as after R7-S15
- **AND** in a third run, where `tasks` is `[]` and `pairs` lacks the session's pair but has others, the first pair of the response is selected with its numbers, with no error, and focus is on the h1

#### Scenario: web-vocabulary/R8-S6 Back to the dictionary
- **GIVEN** the summary
- **WHEN** the student activates "Back to the dictionary"
- **THEN** `/student/vocabulary` is shown without a page reload, its h1 focused

#### Scenario: web-vocabulary/R8-S7 The summary in Russian on a phone
- **GIVEN** the UI language is `ru` and a summary with both lists and long words
- **WHEN** it is shown 360 CSS px wide
- **THEN** it reads «Верно 4 из 6», «Выучено сейчас», «Слова с ошибками», «Тренироваться ещё» and «Вернуться в словарь»
- **AND** every word wraps, the buttons are stacked, and there is no horizontal page scroll

### Requirement: R9 The dictionary shows what is learned

Each row of the student's dictionary list SHALL show "Learned", as icon and text, when the entry's `practice.learned` is true, and "n of 3" when it is not learned and `practice.streak` is 1 or 2. It SHALL show no marker when `practice` is null or the streak is 0.

#### Scenario: web-vocabulary/R9-S1 Each row shows its marker
- **GIVEN** entries whose `practice` is learned; streak 1; streak 2; streak 0; null; and a teacher's learned entry
- **WHEN** the dictionary page is shown
- **THEN** the rows show, in order: a success badge "Learned" with the `check` icon; "1 of 3"; "2 of 3"; nothing; nothing; "From your teacher" and then "Learned"
- **AND** "1 of 3" and "2 of 3" are preceded by the visually hidden text "Practice:", and no marker has an `aria-label`

#### Scenario: web-vocabulary/R9-S2 The markers in Russian on a phone
- **GIVEN** the UI language is `ru` and entries with a long word, the teacher's badge and each kind of marker
- **WHEN** the list is shown 360 CSS px wide
- **THEN** the markers read «Выучено» and «2 из 3» (hidden «Тренировка:»), wrap under the word, and there is no horizontal page scroll

#### Scenario: web-vocabulary/R9-S3 The marker follows practice
- **GIVEN** a student who saw an entry with no marker, then answered it right on the practice page
- **WHEN** the student returns to the dictionary, and then edits that entry
- **THEN** the list is read again and the row shows "1 of 3", and after the edit is saved it still does
- **AND** the answer to the edit has no `practice`: it is read as never practised, is no error, and leaves the marker of the row

#### Scenario: web-vocabulary/R9-S4 Practice against the real backend
- **GIVEN** (Playwright against the real backend) a logged-in student with one seeded word that was never practised
- **WHEN** the student opens "Practise", starts "Type the word", types the word, presses "Check", presses "Next" and returns to the dictionary
- **THEN** the feedback reads "Correct", the summary "1 of 1 correct", and the word's row shows "1 of 3"

### Requirement: R4 A teacher reads the dictionary of an own student

`/teacher/students/{studentId}/vocabulary`, for teachers only, SHALL show the h1 "Dictionary for <name>", a way back to Students, the translation language (when: R12) and the entries of `GET /api/teacher/students/{studentId}/vocabulary`, listed, grouped, searched and paged as in R1, with an "Added by you" or "Added by the student" badge and the marker of R9. It SHALL have loading, empty, no-match and load-error states, and show the not-found page for a student that is not the teacher's.

#### Scenario: web-vocabulary/R4-S1 Only a teacher reaches the page
- **GIVEN** a logged-in student, a logged-in admin and a signed-out visitor, one at a time
- **WHEN** each opens `/teacher/students/7/vocabulary`
- **THEN** each goes where the guard sends their role or to the login page, as for `/teacher`, and no vocabulary or student request is sent

#### Scenario: web-vocabulary/R4-S2 The entries are listed in the order received
- **GIVEN** a logged-in teacher, their student "Anna Smith" with native language `ru` and three entries of an `en` course, two of the lesson "Food" and one of the lesson "Travel", in an order that is not alphabetical
- **WHEN** the teacher opens her dictionary
- **THEN** one list request is sent to `GET /api/teacher/students/{studentId}/vocabulary` with `page=0`, `size=20` and no `q`, and the student and her courses are each read once, the h1 is "Dictionary for Anna Smith" and the count beside it is the response's `total`
- **AND** there is a level 2 heading "Food" and then "Travel", each followed by the course title as a muted line and by a table named by the heading, whose column headers are not visible
- **AND** the rows are in the order received, each with the word, the translation, the sentence when present, "English – Russian" and the buttons "Edit" and "Delete", there is no "Practise" control, and the Students item of the rail is current

#### Scenario: web-vocabulary/R4-S3 Groups, missing values and texts as sent
- **GIVEN** entries of two different lessons both titled "Food", two with `lesson`, `course` and `context` null, a lesson "Travel" cut by the page border, the word "Ёлка" from `ru` to `en`, a sentence with a line break and a word `<img src=x onerror=alert(1)>`
- **WHEN** the teacher looks at the pages
- **THEN** there are two "Food" groups told apart by their course lines, a group "Other words" with no course line, and "Travel" with its course line on both pages
- **AND** the entries without values show no sentence, course line, placeholder or "null"
- **AND** the word and sentence have `lang` equal to `sourceLanguage` and the translation `lang` equal to `translationLanguage`, the titles have no `lang`, "Ёлка" keeps its ё, the sentence keeps its line break and the markup is shown as text

#### Scenario: web-vocabulary/R4-S4 Who added a word and what is learned
- **GIVEN** an entry with `addedBy` "TEACHER" that is learned, one with "STUDENT" and streak 2, and one with "STUDENT" and `practice` null
- **WHEN** the list is shown, and the teacher then saves an edit of the second entry
- **THEN** the rows carry the neutral badges "Added by you", "Added by the student" and "Added by the student", each with the `people` icon hidden from assistive technology
- **AND** after the badge the first shows the success marker "Learned", the second "2 of 3" preceded by the visually hidden "Practice:", and the third no marker, and "From your teacher" is nowhere
- **AND** after the edit, whose answer has no `practice`, the second row still shows "2 of 3"

#### Scenario: web-vocabulary/R4-S5 The student's name in the title
- **GIVEN** the teacher presses "Dictionary" for "Anna Smith" on the students page, and in a second run opens the URL directly or with router state of another user, with the read of the student held
- **WHEN** the page is shown
- **THEN** in the first run the h1 is "Dictionary for Anna Smith" at once
- **AND** in the second it is "Dictionary" until the student read and the courses read have both answered, and then "Dictionary for Anna Smith"

#### Scenario: web-vocabulary/R4-S6 The way back to Students
- **GIVEN** the dictionary of a student at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher activates the way back
- **THEN** the wide page has the link "Back: Students" and the narrow one a title bar with the parent "Students" and a back button, and each opens `/teacher/students` without a reload

#### Scenario: web-vocabulary/R4-S7 The translation language is named
- **GIVEN** a student with native language `ru`, and a second with `en`, with the courses read held
- **WHEN** the page is shown and the read then answers
- **THEN** no language line is shown while it is held, and once it and the student read have both answered, the muted line "Translations are in Russian, the student's native language." or "Translations are in English, the student's native language."

#### Scenario: web-vocabulary/R4-S8 Search is kept in the URL and announced
- **GIVEN** the list is shown on `?page=3` with an empty status region
- **WHEN** the teacher types "  app " and pauses, and in a second run presses Enter before 300 ms pass, with 3 results, then 1, then none
- **THEN** the field, named "Search the dictionary" with `maxLength` 200 in the `search` landmark, keeps focus, one list request is sent with `q=app` and `page=0`, and the URL is replaced with `?q=app`
- **AND** the status region reads "3 words found", "1 word found" and "No words match the search", once each and nothing after the first load

#### Scenario: web-vocabulary/R4-S9 The view is read from the URL
- **GIVEN** `?q=app&page=2`, `?page=abc`, `?q=%20%20`, a `q` longer than 200 UTF-16 units ending in an emoji, and `?page=9` with 45 entries
- **WHEN** each is loaded
- **THEN** the first fills the field and requests `q=app` and `page=1`
- **AND** a bad `page` reads as 1 and a blank `q` as none, a long `q` is cut to at most 200 units without half of the emoji, and `?page=9` becomes `?page=3` with "Loading…" and no empty text meanwhile, each URL rewritten with replace

#### Scenario: web-vocabulary/R4-S10 Pages, Back and Forward and late answers
- **GIVEN** 45 entries, and two searches whose answers are held
- **WHEN** the teacher presses "Next page", goes Back and Forward, then answers the second search before the first
- **THEN** there are pagers above and below reading "Page 1 of 3", "Next page" pushes `?page=2`, keeps focus on a pager button and announces "Page 2 of 3", and Back and Forward restore rows and field without focusing the h1
- **AND** until an answer the old rows stay with `aria-busy="true"`, and the late first answer changes nothing

#### Scenario: web-vocabulary/R4-S11 Loading
- **GIVEN** the list, student and courses responses are held
- **WHEN** the teacher opens the page
- **THEN** the h1, the search field and "Loading…" are shown, "Add word" is disabled with no hint and there is no language line, table, pager or empty text

#### Scenario: web-vocabulary/R4-S12 An empty dictionary
- **GIVEN** a list with no items, `total` 0 and no search, for "Anna Smith", and in a second run with the name unknown because no name was passed and the student read or the courses read failed
- **WHEN** the page is shown
- **THEN** it reads "No words for your courses yet. Words you add, and words Anna Smith adds in your courses, appear here.", and in the second run "the student" stands in place of the name
- **AND** the search field and "Add word" stay, with no table and no pager

#### Scenario: web-vocabulary/R4-S13 A search with no match can be cleared
- **GIVEN** `?q=zzz&page=2` answered with no items and `total` 0
- **WHEN** the teacher presses "Clear search" under "No words match “zzz”."
- **THEN** the field is empty and has focus, the URL has no `q` and no `page`, and page 1 is loaded

#### Scenario: web-vocabulary/R4-S14 A load error and Try again
- **GIVEN** the list request fails with a network error, a 500 or a malformed body, and in another run with 401
- **WHEN** the teacher opens the page and presses "Try again"
- **THEN** an alert "The dictionary could not be loaded." and a secondary "Try again" are shown under the header with no rows and no empty text, the search field stays, and a pending retry has `aria-disabled="true"`, keeps focus and is not sent twice
- **AND** a successful retry moves focus to the search field unless the teacher moved it, and a failed one keeps the alert
- **AND** a 401 goes to the session-ended flow (web-auth R6)

#### Scenario: web-vocabulary/R4-S15 A student who is not the teacher's is not found
- **GIVEN** a direct load for another teacher's, a removed, an unknown and a malformed student id, and in separate runs a 404 from only the list, the student read or the courses read
- **WHEN** the answer arrives
- **THEN** the standard not-found page is shown in the teacher's frame with focus on its h1, with no dictionary content, alert or retry

#### Scenario: web-vocabulary/R4-S16 A student removed while the page is open
- **GIVEN** the dictionary is shown and the student is then removed elsewhere
- **WHEN** the teacher searches, changes the page or presses a "Try again" of the list or of the courses, and the answer is 404
- **THEN** the standard not-found page replaces the dictionary with focus on its h1, also when the list still answers

#### Scenario: web-vocabulary/R4-S17 Another student's dictionary starts fresh
- **GIVEN** the dictionary of one student with a success message and rows
- **WHEN** the teacher reaches the dictionary of another student with the reads held
- **THEN** no row, name, message or language line of the first student is shown, and a late answer for the first changes nothing

#### Scenario: web-vocabulary/R4-S18 The page reads in Russian
- **GIVEN** the UI language is `ru`, the student «Анна Иванова» with native language `ru`, entries added by the teacher and by the student, and in a second run no entries
- **WHEN** the teacher opens the page
- **THEN** the h1 is «Словарь ученика: Анна Иванова», the way back «Назад: Ученики», the badges «Добавлено вами» and «Добавлено учеником», the line «Перевод — на родной язык ученика: Русский.», the button «Добавить слово» and the search field «Поиск по словарю»
- **AND** the empty text is «Слов для ваших курсов пока нет. Здесь появятся слова, которые добавите вы, и слова, которые на ваших курсах добавит ученик: Анна Иванова.», and titles and entry texts are unchanged

#### Scenario: web-vocabulary/R4-S19 The page fits a phone screen
- **GIVEN** a student with a long name, entries with 200, 500 and 1000 character texts with and without spaces, both badges and each marker
- **WHEN** the page is shown 360 CSS px wide in English and Russian
- **THEN** every text and the name wrap with nothing truncated or clipped, "Edit" and "Delete" are fully visible on their own line and the page has no horizontal scroll

### Requirement: R5 A teacher adds, edits and deletes a student's words

The page of R4 SHALL offer "Add word" (terms: R12) with the dialog and checks of R2, over the student's teacher endpoints and courses, and "Edit" and "Delete" on each entry as in R3, with the teacher's texts where they differ. "Add word" SHALL be disabled, with a described hint, when no course is offered or the student is deactivated. A 404 for the student SHALL show the not-found page. Focus SHALL never fall to the body.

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

### Requirement: R10 A student imports words from a pasted list

The student's dictionary page SHALL offer "Import", a dialog that sends a course and the pasted text unchanged to `POST /api/student/vocabulary/import`. The browser SHALL NOT parse a line: it only counts non-blank lines and UTF-16 units, and blocks a blank text, more than 300 such lines or 60,000 units. The answer SHALL be shown as counts, the rejected lines staying in the dialog with their numbers and reasons. A failed request SHALL keep the text.

#### Scenario: web-vocabulary/R10-S1 The Import button follows Add word
- **GIVEN** a student with native language `ru` whose courses are, in separate runs: one suitable; none; one with target `ru`; a held read; a failed read
- **WHEN** the dictionary page is shown
- **THEN** a quiet button "Import" with the `plus` icon stands after "Practise" and before "Add word", enabled only with a suitable course
- **AND** in the two runs with no suitable course "Import" and "Add word" are natively disabled and both described by the one hint of R2-S1, which is shown once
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
- **AND** then the dialog closes and the page message reads "4 words added, 2 already in your dictionary. You can find the new words under “Other words”.", also when the student chose another course with a target language before the last import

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

### Requirement: R12 Terms by course on the dictionary pages

Both dictionary pages SHALL list words and terms (`kind=ALL`) and show, add, edit, delete and import a `TERM` with term texts. A term without a lesson SHALL stand under its course, a definition SHALL never be cut, and a course without a target language SHALL be offered. A student of words only (no such course, no term shown) SHALL see no change. Until `ui-dictionary-term-practice`, "Practise" SHALL be absent for a student found to have no word.

#### Scenario: web-vocabulary/R12-S1 A student of words only sees no change
- **GIVEN** a student with native language `ru`, courses with targets `en` and `ru` and none without a target language, and words with and without a lesson, and in a second run the teacher's page of such a student
- **WHEN** the page is loaded, also with `q` of no match in the URL, searched with 1 result and with none, and a word is added, edited and deleted
- **THEN** each list request and the teacher's courses read carry `kind=ALL` and no other request differs from R1-R11: in particular no `kind=WORD` read is sent
- **AND** the header button, dialog title, field labels, column header "Word", "Other words", the no-match text, the announcements "1 word found" and "No words match the search", the order of rows and the focus after the delete are as in R1-R11

#### Scenario: web-vocabulary/R12-S2 Terms stand under their course and every row is shown once
- **GIVEN** a student whose page holds, in this received order: two lesson groups, "Atoms" (a word, then a term) and "Food" (a word), then, alternating, lessonless words, terms of two different courses both titled "Physics", and terms with `course` null
- **WHEN** the page is shown in `en` and `ru`
- **THEN** the level 2 headings are, in this order, "Atoms", "Food", "Other words", "Physics", "Physics" (the course of the first received term first) and "Other terms" («Другие термины»), with no course line under the last four
- **AND** each row stands under the heading of its own lesson, course or group, in the received order inside it, every received entry has exactly one row, and no other row exists
- **AND** the hidden name column header of a table is "Word" for words only, "Term" for terms only and "Word or term" for both

#### Scenario: web-vocabulary/R12-S3 Grouping and paging lose no entry and repeat none
- **GIVEN** 45 entries, words and terms of two courses and of none in alternating order, some words and some terms in lessons
- **WHEN** the student opens pages 1, 2 and 3, and in a second run searches
- **THEN** the rows of the three pages together are the 45 entries, each once, and each page has its own headings, a course's heading repeating on each page that has its terms, with no "continued"
- **AND** the search shows exactly the entries of its answer, grouped the same way

#### Scenario: web-vocabulary/R12-S4 Delete in a gathered group moves the focus in the shown order
- **GIVEN** the received order: a term of "Physics", a lessonless word, a second term of "Physics", and the list read after the delete held
- **WHEN** the student deletes the first term, and in a second run the second term
- **THEN** the focus is on "Edit" of the second term, the next shown row, and in the second run, where it is the last shown row, on "Edit" of the first term, the previous shown row
- **AND** the other rows stay under their headings

#### Scenario: web-vocabulary/R12-S5 A definition is shown, edited and saved unchanged
- **GIVEN** a term whose definition is 500 characters with leading and trailing spaces, double spaces, quotes, `**` and `$x \cdot x$`
- **WHEN** the page is shown, the student opens "Edit term" and presses "Save" without typing, and in a second run changes only the term
- **THEN** the row and the "Definition" field hold the definition character by character
- **AND** the `PATCH` body is exactly `{}`, and in the second run exactly `{"text": "<new>"}`, the new term as typed with its outer spaces
- **AND** after a save the row shows the answer's values

#### Scenario: web-vocabulary/R12-S6 Long terms and definitions are never cut on a phone
- **GIVEN** (Playwright) a term of 200 characters and definitions of 500 characters, one without spaces, on both dictionary pages in `en` and `ru`
- **WHEN** the list and the edit dialog are shown 360 CSS px wide
- **THEN** each term and definition wraps and none is truncated, clamped or clipped, and there is no horizontal scroll
- **AND** the whole definition in the edit field is reachable by the field's own scrolling or growth, and "Save" is reachable

#### Scenario: web-vocabulary/R12-S7 Editing a term never changes its kind or course
- **GIVEN** a term with a course and a lesson, and in a second run one with both null
- **WHEN** the student opens its "Edit", changes the definition and the example to texts with leading, trailing and double spaces, a line break and `$x$`, and saves
- **THEN** the dialog "Edit term" shows the lines "Course: <title>" and "Lesson: <title>" when present and no languages line, then "Term", a 3-row text area "Definition" and "Example (optional)", each with `lang` equal to `sourceLanguage`, with focus on "Term"
- **AND** the `PATCH` body holds exactly `translation` and `context`, each exactly as typed, with no `kind`, `courseId` or language, the row stays in its group and a status reads "“<term>” saved."

#### Scenario: web-vocabulary/R12-S8 Adding a term
- **GIVEN** a student whose only offered course is "Physics", instruction language `ru`, with no target language
- **WHEN** the student presses "Add term", fills the fields and presses "Add"
- **THEN** the header button reads "Add term" and the dialog "Add a term" has "Course" preselected, "Term", a 3-row text area "Definition" and "Example (optional)", the three with `lang="ru"`
- **AND** the `POST` body is exactly `courseId`, `text`, `translation` and `context` as typed, with no `kind`
- **AND** a status reads "“<term>” added. You can find it under “Physics”." and the list is read again

#### Scenario: web-vocabulary/R12-S9 With courses of both kinds the dialog follows the chosen course
- **GIVEN** a student with a course with target `en` and two without a target language, in `en` and `ru`
- **WHEN** the student opens the add dialog, types in the three fields with none chosen, chooses a term course, types a line break in "Definition", and then chooses the word course
- **THEN** the header button reads "Add word or term" and the dialog "Add a word or term" in every step, with no course chosen at first and the labels "Word or term", "Translation or definition" (one line) and "Sentence (optional)"
- **AND** with the term course the labels and the field are those of R12-S8, and with the word course those of R2-S4
- **AND** every typed text is kept, and the line break is a space in the one-line "Translation" and in the body then sent

#### Scenario: web-vocabulary/R12-S10 Importing terms
- **GIVEN** a student whose only offered course is "Physics" with no target language, and in a second run one with courses of both kinds
- **WHEN** the student opens "Import", pastes two lines with leading and trailing spaces and presses "Import", and the answer adds 2
- **THEN** the dialog "Import terms" has "Course", no pair line, the text area "Terms", the hint "One term per line: term — definition, with a dash that has a space on each side, or a tab." with no example, and the counter
- **AND** the body is exactly `courseId` and `text`, the text unchanged, and the message reads "2 terms added. You can find the new terms under “Physics”."
- **AND** in the second run the dialog is "Import words or terms" and, with none chosen, the text area "Words or terms" with the hint "One word or term per line: word — translation, or term — definition, with a dash that has a space on each side, or a tab.", and choosing a course shows the texts of its kind
- **AND** in `ru`, answers that add 1, 3 and 5 terms read «Добавлен 1 термин.», «Добавлено 3 термина.» and «Добавлено 5 терминов.», each followed by «Ищите в разделе «Physics».»

#### Scenario: web-vocabulary/R12-S11 An import never goes into a course the person did not choose
- **GIVEN** the filled import dialog with a term course chosen, in separate runs: a 404 and a re-read that leaves one other course; a partial result; a partial result followed by a change to another course
- **WHEN** the person presses "Import" again
- **THEN** after the 404 the choice is empty, also with one course left, the request of that press has no `courseId`, the backend refuses it and nothing is saved, and the choice stays empty and no request names a course until the person chooses one
- **AND** after a partial result the same course stays chosen and is sent, and after a change the newly chosen one is sent
- **AND** when the partial result added 2 terms to "Physics" and the last import, into another course, adds 1 and rejects nothing, the page message counts 1 and names the last course's place, in separate runs from "Physics" to the term course "Chemistry" ("1 term added. You can find the new terms under “Chemistry”."), from "Physics" to a course with a target language ("1 word added", under “Other words”) and from that course to "Physics"
- **AND** the add dialog after a 404 likewise has no course chosen
- **AND** when the partial result added 2 terms to "Physics", the person chooses another course and then "Physics" again, and the last import adds 1 and rejects nothing, the message reads "3 terms added. You can find the new terms under “Physics”."
- **AND** when "Physics" is the only offered course and the re-read after a 404 answers only "English B1" with target `en`, the add dialog and, in another run, the import dialog keep their title, labels and fields ("Add a term", "Term", "Definition"; "Import terms", "Terms") and the typed texts with no course chosen, and choosing "English B1" shows the labels and fields of a word course, the title staying

#### Scenario: web-vocabulary/R12-S12 The teacher's page lists and writes terms
- **GIVEN** a teacher's page of "Anna Smith", native `ru`, whose courses read holds only courses with no target language, in `en` and `ru`, and in a second run also a course with target `en`
- **WHEN** the page is shown and the teacher adds, edits, imports and deletes a term
- **THEN** the courses read is `GET .../vocabulary/courses?kind=ALL` and each list request carries `kind=ALL`
- **AND** in the first run there is no translation language line, the header button reads "Add term", the empty text reads "No terms for your courses yet. Terms you add, and terms Anna Smith adds in your courses, appear here." and no field has `lang`
- **AND** the writes use the teacher endpoints with the bodies of R12-S7, S8 and S10, the delete body reads "The term is removed from the student's dictionary. This cannot be undone.", and the messages "“<term>” added to Anna Smith's dictionary. You can find it under “<course>”." and, for the import, "2 terms added to Anna Smith's dictionary. You can find the new terms under “<course>”."
- **AND** in the second run the language line is shown, the word course's translation field is labelled "Translation (Russian)" and with `total` 0 the empty text reads "No words or terms for your courses yet. Words and terms you add, and those Anna Smith adds in your courses, appear here."
- **AND** with the student deactivated, "Add term" in the first run and "Add word or term" in the second are natively disabled, as is "Import", with the hint "This student's account is deactivated, so terms cannot be added." and "This student's account is deactivated, so words and terms cannot be added."
- **AND** in `ru`, imports that add 1, 3 and 5 terms read «Словарь ученика: Anna Smith. Добавлен 1 термин.», «Словарь ученика: Anna Smith. Добавлено 3 термина.» and «Словарь ученика: Anna Smith. Добавлено 5 терминов.», each followed by «Ищите в разделе «<course>».»

#### Scenario: web-vocabulary/R12-S13 Page texts follow the courses and the terms
- **GIVEN** a student, in separate runs: only courses with no target language; courses of both kinds; only word courses and a first answer that holds a term; only word courses and no term, the courses read held or failed; in `en` and `ru`
- **WHEN** the page is shown with `total` 0 and no search (not in the third run), and searched with 1, 3 and 5 results and with none
- **THEN** the header button reads "Add term", "Add word or term", "Add word" and "Add word" by run
- **AND** the empty text reads "No terms yet. Terms you add, and terms your teacher adds for you, appear here." in the first run, "No words or terms yet. Words and terms you add, and those your teacher adds for you, appear here." in the second and as in R1-S16 in the fourth
- **AND** in the first three runs the announcements read "1 entry found", "3 entries found", "5 entries found" (Russian «Найдена 1 запись», «Найдено 3 записи», «Найдено 5 записей»), and no match is announced and shown as "Nothing found" («Ничего не найдено»)
- **AND** in the fourth run they are the word texts of R1
- **AND** in a further run, with one course whose target is the native language and one with none, the header button reads "Add term" and the empty text is that of the first run

#### Scenario: web-vocabulary/R12-S14 Row texts follow the kind of the entry
- **GIVEN** a list with a teacher's term, with an example and practice null, and a word, in `en` and `ru`
- **WHEN** the page is shown and the student opens the term's "Delete"
- **THEN** the term's row has the term, the badge, the marker, the definition and the example, the last three texts with `lang` equal to `sourceLanguage`, and no language pair
- **AND** the dialog "Delete “<term>”?" reads "The term is removed from your dictionary. This cannot be undone." with "Keep term" and "Delete term", and the word's dialog is that of R3-S6

#### Scenario: web-vocabulary/R12-S15 A term refusal is said in term words
- **GIVEN** the add, edit, delete and import dialogs of a term, on the student's page and, in a second run, on the teacher's page of "Anna Smith"
- **WHEN** the backend answers, in separate runs, 409 `DUPLICATE_ENTRY`, 409 `VOCABULARY_LIMIT_REACHED`, 404 to "Save", 409 `VOCABULARY_LIMIT_REACHED` to an import, and an import that rejects lines with each `field` and `code` of R10-S9
- **THEN** on the student's page the alerts read "This term is already in the dictionary." and "The dictionary is full. Delete entries you no longer need, then try again.", and the gone banner "This term no longer exists."
- **AND** the reasons read "The term is missing.", "The definition is missing.", "The term is longer than 200 characters." and "The definition is longer than 500 characters.", the other two as for words
- **AND** the student's refused import reads "Nothing was added: these terms would take the dictionary over its limit. Import fewer lines or delete entries."
- **AND** on the teacher's page the two alerts read "This student already has this term in this course." and "The student's dictionary is full. Entries need to be deleted before new ones can be added.", the refused import "Nothing was added: these terms would take the student's dictionary over its limit. Import fewer lines or delete entries.", and the gone banner and the reasons are those above

#### Scenario: web-vocabulary/R12-S16 A malformed kind is a load error
- **GIVEN** in separate runs, an entry with no `kind`, with `kind` "OTHER", a `TERM` with a `translationLanguage`, and a `WORD` with none
- **WHEN** the list is read
- **THEN** the load error of R1-S18 is shown and no row

#### Scenario: web-vocabulary/R12-S17 A student with terms and no word gets no Practise (until `ui-dictionary-term-practice`)
- **GIVEN** a student whose list answer holds terms and no word, with the read `GET /api/student/vocabulary?kind=WORD&page=0&size=1` held
- **WHEN** the read answers, in separate runs, `total` 0, `total` 3 and a failure
- **THEN** exactly one such read is sent, and while it is held "Practise" stays disabled with no hint, as before the list answered
- **AND** with `total` 0 neither "Practise" nor its hint is in the page, and with `total` 3 or a failure "Practise" is the link
- **AND** a list answer that holds a word shows the link and sends no such read

#### Scenario: web-vocabulary/R12-S18 Practise follows deletes, writes and late reads (until `ui-dictionary-term-practice`)
- **GIVEN** a student with a course without a target language and terms, in separate runs: with a word, the word is deleted; with a word, "Save" and, in another run, "Delete word" of it answer 404; a held `kind=WORD` read followed by a list answer with a word; a held read followed by a newer read; with `?q=a` in the URL, so the link is shown, "Practise" focused while the read is held; with no word and the read answered `total` 0, the student adds a term and, in another run, imports terms
- **WHEN** the answers arrive, the older one last, and each list answer after a delete, a 404, an add or an import holds only terms
- **THEN** after the delete and after each 404 a new `kind=WORD` read is sent and `total` 0 removes "Practise", the link staying until then
- **AND** after the add and after the import a second `kind=WORD` read is sent, and when it answers `total` 1 "Practise" is the link again
- **AND** a late answer of an older read changes nothing
- **AND** when the focused link leaves the page the focus is on the search field

#### Scenario: web-vocabulary/R12-S19 Practise with an empty result (until `ui-dictionary-term-practice`)
- **GIVEN** a student, in separate runs: a search with no match with a course without a target language; the same with a term shown before and only word courses; a list with `total` 0 and no search with only courses without a target language; the same with courses of both kinds; the first with the courses read answered only after the no-match answer
- **WHEN** the answers arrive, the `kind=WORD` read answering `total` 0
- **THEN** each of the first two runs sends one such read and then has no "Practise", and so does the fifth once the courses are read
- **AND** the third has no "Practise" and no hint about practising, and the fourth has the disabled button and hint of R6-S3

#### Scenario: web-vocabulary/R12-S20 A term against the real backend
- **GIVEN** (Playwright against the real backend) a student with a course with no target language and an empty dictionary, in `en` and in `ru`, the second 360 CSS px wide
- **WHEN** the student adds a term, edits its definition, reloads the page and deletes it
- **THEN** the term is listed under the course title with its definition, the new definition is shown also after the reload, and then the empty text
- **AND** at 360 CSS px the page has no horizontal scroll in any step
