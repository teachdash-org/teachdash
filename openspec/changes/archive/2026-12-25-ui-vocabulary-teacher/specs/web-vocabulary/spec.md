## ADDED Requirements

### Requirement: R4 A teacher reads the dictionary of an own student

`/teacher/students/{studentId}/vocabulary`, for teachers only, SHALL show the h1 "Dictionary for <name>", a way back to Students, the translation language and the entries of `GET /api/teacher/students/{studentId}/vocabulary`, listed, grouped, searched and paged as in R1, with an "Added by you" or "Added by the student" badge and the marker of R9. It SHALL have loading, empty, no-match and load-error states, and show the not-found page for a student that is not the teacher's.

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

The page of R4 SHALL offer "Add word" with the dialog and checks of R2, over the student's teacher endpoints and courses, and "Edit" and "Delete" on each entry as in R3, with the teacher's texts where they differ. "Add word" SHALL be disabled, with a described hint, when no course is offered or the student is deactivated. A 404 for the student SHALL show the not-found page. Focus SHALL never fall to the body.

#### Scenario: web-vocabulary/R5-S1 The controls by keyboard
- **GIVEN** a suitable course and 21 entries with "apple" on page 1, at 64rem and wider
- **WHEN** the teacher moves through the page with Tab
- **THEN** the order is "Back: Students", "Add word", the search field, the top pager, "Edit" and "Delete" of each row in list order, then the bottom pager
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
