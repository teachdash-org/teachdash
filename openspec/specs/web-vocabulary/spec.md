# web-vocabulary Specification

## Purpose
The student's dictionary in the web client: the words grouped by lesson with search and paging, adding words by hand, editing and deleting them, in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The student's dictionary list

`/student/vocabulary`, for students only, SHALL show the h1 "Dictionary" and the entries of `GET /api/student/vocabulary` (20 a page) in the order received, under a heading per lesson ("Other words" without one), each with word, translation, language pair, the sentence when present and a "From your teacher" badge on a teacher's entry, texts as sent. It SHALL have search and a pager kept in the URL, and loading, empty, no-match and load-error states.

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

#### Scenario: web-vocabulary/R1-S19 Searches and pages are announced
- **GIVEN** the list is loaded and the status region is empty
- **WHEN** the student searches with 3 results, then with 1, then with none, and presses "Next page" in another run
- **THEN** the region reads "3 words found", "1 word found", "No words match the search" and "Page 2 of 3", once each, and nothing after the first load
- **AND** in Russian it reads «Найдено 3 слова», «Найдено 1 слово», «Найдено 5 слов» and «По запросу слов не найдено»

### Requirement: R2 A student adds a word by hand

The page SHALL offer "Add word", a dialog that sends `POST /api/student/vocabulary` with a course, the word, the translation and an optional sentence. It offers only courses whose target language is set and differs from the student's native language. Without one, "Add word" SHALL be disabled, with a hint once the courses are read. The dialog SHALL show field errors under their fields and other refusals as a message, and keep the typed texts.

#### Scenario: web-vocabulary/R2-S1 Without a suitable course the button is disabled with a hint
- **GIVEN** a student with native language `ru` whose courses are, in separate runs: none, one with no target language, and one with target `ru`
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
- **GIVEN** courses with targets `en`, none and the student's native language, and in a second run two suitable courses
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

Each entry, also a teacher-added one, SHALL have "Edit" and "Delete". Edit is a dialog for the word, translation and sentence, with course, lesson and languages read-only, sending only the changed fields with `PATCH /api/student/vocabulary/{id}`. Delete SHALL ask for confirmation first. An entry that is gone (404) SHALL be reported and the list read again. One success or gone message SHALL show at a time, until the view changes or a dialog opens. Focus SHALL never fall to the body.

#### Scenario: web-vocabulary/R3-S1 The row buttons name their word and work by keyboard
- **GIVEN** a suitable course and 21 entries with "apple" and "Ёлка" on page 1, with the UI in `en`, and in a second run in `ru`
- **WHEN** the student moves through the page with Tab
- **THEN** the order is "Add word", the search field, the top pager, then "Edit" and "Delete" of each row in list order, then the bottom pager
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
