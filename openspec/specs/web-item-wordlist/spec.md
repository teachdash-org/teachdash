# web-item-wordlist Specification

## Purpose
A teacher writes a list of words with translations in the lesson editor. A student reads it in the lesson and adds words from it to their own dictionary; a teacher previews the same list without the add actions. In a course without a target language the same item is a list of terms with definitions, with no translation language to choose.

## Requirements

### Requirement: R1 The teacher adds a word list and edits its words and translation language

The client SHALL register the type `wordlist` (last entry; group "Material"), offered as a word list only for a course with a target language (else R4 applies). A new item opens as a draft. Its Editor SHALL hold a "Translation language" select of every language code, 1 to 50 rows of a word and a translation with add, remove and character counters, emit `{translationLanguage, words}` as typed (no key if its payload has none and none is chosen), and show a 400 at the fields of its paths.

#### Scenario: web-item-wordlist/R1-S1 The registry entry and the catalogue row of the type
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entry of `wordlist` is read and `initialPayload`, `draftPayload` and `outlineText` are called
- **THEN** it is the twentieth and last entry of `ITEM_TYPES`, its names are the keys `items.types.wordlist.short`, `.full` and `.description` ("Vocab", "Word list", "Words with translations the student can add to the dictionary."; «Лексика», «Список слов», «Слова с переводом, которые ученик может добавить в словарь.»), its group is "Material" after "Embed" and its icon is `book`
- **AND** `initialPayload` returns `null`, `draftPayload` returns `{"translationLanguage": "", "words": [{"word": "", "translation": ""}]}`, a new object on each call, and the entry has no `answerBody` and no `AnswerResult`
- **AND** `outlineText` of a payload whose first row is `{"word": "apple", "translation": "яблоко"}` returns "apple - яблоко" (an ASCII hyphen), with one side blank the other side alone, and `""` for a blank row, a malformed payload and `null`, and never throws

#### Scenario: web-item-wordlist/R1-S2 The picker offers "Word list" only for a course with a target language
- **GIVEN** the lesson page of a course with the target language `en`, in a second run of a course with no target language, in a third run of a course whose request failed, and in a fourth run a course with the target language `en` and the UI language `ru`
- **WHEN** the teacher opens the picker
- **THEN** in the first run the group "Material" lists "Theory", "Image", "Audio", "Video", "Link", "Embed" and then "Word list" (600) with the `book` icon and its description, and the other groups are as web-content-items R2-S2 says
- **AND** in the second and third runs there is no "Word list" entry and every other entry is there; "Term list" stands in its place in the second run (R4-S1) and is not there in the third
- **AND** in the fourth run the entry reads «Список слов» with «Слова с переводом, которые ученик может добавить в словарь.», and at 360 CSS px nothing is clipped and there is no horizontal scroll

#### Scenario: web-item-wordlist/R1-S3 A pick opens a draft and the first Save creates the item
- **GIVEN** the picker of an empty part in a course with the target language `en`, UI language `en`
- **WHEN** the teacher picks "Word list", chooses "Russian" in "Translation language", types "apple" and "яблоко" in the row and presses "Save"
- **THEN** the pick sends no request and the editor shows the select with the placeholder "Choose a language" and no language chosen, and one row with both inputs empty
- **AND** "Save" sends exactly one `POST` with the type `wordlist` and the payload `{"translationLanguage": "ru", "words": [{"word": "apple", "translation": "яблоко"}]}`, nothing trimmed, and after the 201 the note reads "Saved", the row of the outline reads "Vocab, apple - яблоко" and focus is on the editor heading (web-content-items R16-S2)

#### Scenario: web-item-wordlist/R1-S4 "Add word" and "Remove word" move the rows, the focus and the counter, within 1 and 50
- **GIVEN** the Editor with the rows "apple", "dog" and "house" (a component test), in a second run with one row and in a third with 50 rows
- **WHEN** the teacher presses "Add word", then "Remove word" of the "dog" row, then "Remove word" of the last row
- **THEN** the group "Words" holds the hint "Up to 50 words. A word is up to 100 characters, a translation up to 200." and the counter "Words: n of 50", which follows the rows; "Add word" appends an empty row and focuses its word input
- **AND** a removal asks no question and sends nothing, the row goes, and focus is on the word input of the row that took its place, or of the row before it when the removed row was the last
- **AND** with one row its "Remove word" is natively disabled, with 50 rows "Add word" is natively disabled, mounting calls `onChange` zero times and each change calls it with `{translationLanguage, words}`, every row in order and as typed

#### Scenario: web-item-wordlist/R1-S5 The language select lists every language by name and recovers from a failed load
- **GIVEN** `GET /api/languages` answering nine codes, and in a second run failing with a server error, in the UI language `en` and `ru`
- **WHEN** the Editor of a new list in a course with the target language `en` is shown, and in the second run the teacher presses "Try again" after the backend recovers
- **THEN** the select "Translation language" («Язык перевода») offers every answered code, the course's target language included, each by its name in the UI language and sorted by that name, after the placeholder and with no default
- **AND** in the second run the alert "The list of languages could not be loaded." stands with "Try again", the rows stay editable, and after the retry the options are there and focus is on the select

#### Scenario: web-item-wordlist/R1-S6 Character counters appear near the limit and mark an overrun
- **GIVEN** the Editor with one row (a component test), UI language `en`
- **WHEN** the word holds 79, 80, 100 and 101 characters and the translation 159, 160, 200 and 201, and in a last run the word is 40 emoji and then 51 emoji
- **THEN** under the word there is no counter at 79, "Characters: 80 of 100" in muted text at 80 and at 100, and "Characters: 101 of 100" in the danger colour with the alert icon at 101; under the translation the same at 160, 200 and 201 of 200 (Russian «Символов: 80 из 100»)
- **AND** a shown counter describes its input (`aria-describedby`), the length counts UTF-16 units as the backend does (51 emoji read "Characters: 102 of 100"), no input has `maxlength`, and "Save" stays enabled

#### Scenario: web-item-wordlist/R1-S7 Backend errors stand under their fields and the first takes focus
- **GIVEN** the Editor with three rows and `PATCH` answered 400 `VALIDATION_FAILED` with `payload.translationLanguage` `REQUIRED`, `payload.words[0].word` `REQUIRED`, `payload.words[1].word` `TOO_LONG`, `payload.words[1].translation` `REQUIRED` and `payload.words[2].translation` `TOO_LONG`; in later runs `payload.translationLanguage` `INVALID_FORMAT`, `payload.words` `REQUIRED`, `payload.words` `TOO_LONG` and `payload` `UNKNOWN_FIELD`, in `en` and `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the first run shows "Choose the translation language." at the select, "Enter the word.", "The word is longer than 100 characters. Shorten it.", "Enter the translation." and "The translation is longer than 200 characters. Shorten it." at their inputs, each input marked (`aria-invalid="true"`) and described by its message, focus on the select, and no footer banner (Russian «Выберите язык перевода.», «Введите слово.», «Слово длиннее 100 символов. Сократите его.», «Введите перевод.», «Перевод длиннее 200 символов. Сократите его.»)
- **AND** `INVALID_FORMAT` at the language reads the same as `REQUIRED`; the `payload.words` runs show "Add at least one word." and "A list holds at most 50 words. Remove some." («Добавьте хотя бы одно слово.», «В списке не больше 50 слов. Удалите лишние.») under "Add word", and the footer banner is shown too, because no input is marked (web-content-items R7-S13); the path `payload` adds the footer banner "Some of the entered values are not valid." (web-content-items R7-S13)
- **AND** the client stops no Save itself, the typed text stays, and the messages are gone at the next Save

#### Scenario: web-item-wordlist/R1-S8 A version conflict and "Load saved version" show the saved rows
- **GIVEN** a saved word list open with an unsaved change, and `PATCH` answered 409 `VERSION_CONFLICT` while the stored item has other rows and another translation language
- **WHEN** the teacher presses "Save", then "Load saved version" and "Discard changes"
- **THEN** the conflict banner of web-content-items R8-S15 is shown with "Save again" and "Load saved version" and the typed rows stay
- **AND** after "Discard changes" the select and the rows show the stored language and rows, and no earlier row is left (web-content-items R8-S17)

#### Scenario: web-item-wordlist/R1-S9 A stored word list in a course with no target language is still shown and editable
- **GIVEN** a stored `wordlist` item with the translation language `ru` in a course with no target language, UI language `en`
- **WHEN** the teacher opens the lesson and chooses its row, changes a word and saves
- **THEN** the row reads "Terms" with its outline text, the Editor is the term list's (R4) with the stored rows and no language select, and "Save" sends the `PATCH` with the stored `translationLanguage` `ru` unchanged
- **AND** the picker of that course has "Term list" and no "Word list"

#### Scenario: web-item-wordlist/R1-S10 Keyboard, Russian and a 360 px screen, against the real backend
- **GIVEN** the real backend, a teacher with a course with the target language `en` and the UI language `ru`, on `desktop-chromium`, `phone-chrome` and `phone-safari` (a Playwright test)
- **WHEN** the teacher adds a list of three words by keyboard, tabs through it, then adds words up to 50 rows, saves and reloads
- **THEN** below 50 rows Tab goes from the Title field to the select, then word, translation and "Remove word" of each row, then "Add word", then the footer; Enter in a row input saves the form and adds no row
- **AND** the saved rows and language are there after the reload, the inputs carry the word's content language and the chosen language as `lang`, and at 360 CSS px there is no horizontal scroll and "Save" is not covered when reached

### Requirement: R2 The student sees the words and the preview shows the same without add actions

The client SHALL show a `wordlist` item as a list of its words in stored order, each with its translation, under a line naming the translation language (but see R4). The student's lesson page SHALL give each row an "Add" button and the list one "Add all". The teacher's views, the preview page and "How students see it", SHALL show the list with no add action. Word and translation SHALL be plain text in the student row, both teacher views, the outline text and the buttons' accessible names.

#### Scenario: web-item-wordlist/R2-S1 Words in stored order with the translation language named
- **GIVEN** a student's lesson of a course with the target language `en` holding a list with the translation language `ru` and the words "apple" / "яблоко" and "dog" / "собака", UI language `en`, and in a second run `ru`
- **WHEN** the lesson page is shown
- **THEN** the item shows "Translation: Russian" («Перевод: Русский», the name as the UI's `languages.ru` holds it, with its capital), then "apple", "яблоко" and "dog", "собака" as one list in that order, each word with `lang="en"` and each translation with `lang="ru"`
- **AND** each row has a button "Add" («Добавить») with the accessible name "Add: apple" («Добавить: apple»), the list has one button "Add all" («Добавить все»), no add button is a primary button, and no request is sent until one is pressed

#### Scenario: web-item-wordlist/R2-S2 The preview page and "How students see it" have no add actions
- **GIVEN** a saved list
- **WHEN** the teacher opens the lesson preview page, and then the item in the editor
- **THEN** both show the translation language line and the words with their translations as R2-S1 says
- **AND** neither has an "Add", "Add all" or other button of the item, and no add request is sent

#### Scenario: web-item-wordlist/R2-S3 The preview of a saved item with no complete row shows the empty line
- **GIVEN** a saved word list open in the editor at 80rem and wider (a component test), and in a second run the `View` given the projected content of a payload with no language chosen and one complete row (a component test)
- **WHEN** the teacher clears every input of the rows, and then fills both inputs of one row
- **THEN** after the preview delay "How students see it" first shows the muted line `items.editor.preview.empty` («Здесь появится текст так, как его увидят ученики.») alone
- **AND** then it shows that row only, under the "Translation:" line of the chosen language, rows with a blank side left out
- **AND** the second run shows the row and no "Translation:" line
- **AND** a draft keeps the muted line "Appears here after you save the item." and no box (web-content-items R15-S2)

#### Scenario: web-item-wordlist/R2-S4 The longest list fits narrow and wide screens in both languages
- **GIVEN** a list of 50 rows with words of 100 characters and translations of 200, one of each without a space, in `en` and `ru`
- **WHEN** the student's lesson page is shown at 320, 360 and 1280 CSS px (a browser test)
- **THEN** every word and translation is shown whole, long words breaking inside their box, with no truncation and no horizontal scroll
- **AND** no button overlaps a text or another button

#### Scenario: web-item-wordlist/R2-S5 Words and translations are shown as plain text
- **GIVEN** a saved list with the row word `**bold** <b>x</b>` and translation `$x^2$ [link](https://example.com)` (component tests)
- **WHEN** the student's lesson page, the lesson preview page, "How students see it" and the outline row are shown
- **THEN** each view shows both values character for character as typed, with no bold text, no `b` element, no formula and no link made from them
- **AND** the row's button is named "Add: **bold** <b>x</b>", and the outline row reads "Vocab, **bold** <b>x</b> - $x^2$ [link](https://example.com)"

#### Scenario: web-item-wordlist/R2-S6 A translation of a word list keeps its look
- **GIVEN** a student's lesson and the preview page of a course with the target language `en`, holding a list in `ru` whose translation of "apple" is "яблоко\nплод" (component tests)
- **WHEN** the list is shown
- **THEN** the translation's text is the stored string and it has no mark `data-lines`, unlike a definition of a term list (R4-S7), so it is shown as before, its line break as a space (on screen: R4-S14), under the "Translation: Russian" line

### Requirement: R3 A student adds one word or all words to the dictionary

On the student's lesson page "Add" SHALL post `{words: [the row's word]}` and "Add all" `{all: true}`, one request per item at a time, also in a term list (R4). Its start SHALL clear the item's result line and, except for "Try again", its alerts. A 200 SHALL mark "In your dictionary" exactly the rows whose word is in `added[].text` or `skipped[].word`, and report both counts. A refusal or failure SHALL show its message and mark nothing. Marks and messages last while the lesson stays loaded.

#### Scenario: web-item-wordlist/R3-S1 "Add" sends the word and the row reads "In your dictionary"
- **GIVEN** a student's lesson with a list holding "apple" and "dog", and the add answering 200 with one added entry, in `en` and `ru`
- **WHEN** the student presses "Add" of "apple" with the keyboard
- **THEN** exactly one `POST /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/vocabulary` is sent with the body `{"words": ["apple"]}`
- **AND** the button of that row is replaced by a success badge with the `check` icon and "In your dictionary" («В вашем словаре»), which takes focus, so the next Tab is the "Add" of "dog", whose row is unchanged
- **AND** the line "Added: 1." («Добавлено: 1.») stands under the language line and is announced

#### Scenario: web-item-wordlist/R3-S2 "Add all" reports added and skipped and marks every row
- **GIVEN** a list of "pear" / "груша", "apple" / "яблоко" and "pear" / "бергамот", the add answering 200 with two added entries and one skipped word of the reason `DUPLICATE`, in a second run only skipped words, and in a third run the student first presses "Add" on the second "pear" row
- **WHEN** the student presses "Add all", in the third run that row's "Add"
- **THEN** the body is `{"all": true}`, every row reads "In your dictionary" and the line reads "Added: 2. Already in your dictionary: 1." («Добавлено: 2. Уже в словаре: 1.»), a zero part being left out
- **AND** "Add all" stays, has the focus again and is `aria-disabled="true"`, so a further press sends nothing
- **AND** in the third run the body is `{"words": ["pear"]}`, the answer adds "pear", and both "pear" rows are marked, since each holds the word the answer names, with focus on the pressed row's badge; the dictionary takes the translation of the first stored row with that word

#### Scenario: web-item-wordlist/R3-S3 While a request runs the button is busy and nothing else is sent
- **GIVEN** two word lists in a lesson and the add of the first held
- **WHEN** the student presses "Add" of a row and then presses it again, another "Add" and "Add all" of that list, and then "Add" in the second list
- **THEN** the pressed button reads "Adding…" («Добавление…») with `aria-busy="true"`, is natively disabled and keeps its width, and the other add buttons of that list are disabled
- **AND** one request is sent for the first list, and the second list sends its own request
- **AND** each answer puts focus on the target its case names (R3-S1, R3-S2, R3-S4 to R3-S7), unless the student has focused another control or pressed an add button of another list before it; then it moves no focus, so here only the answer of the second list does

#### Scenario: web-item-wordlist/R3-S4 A full dictionary says so and marks nothing
- **GIVEN** a list where "Add" of one row has been answered, so its line "Added: 1." stands, and the next add answering 409 `VOCABULARY_LIMIT_REACHED` to every later request
- **WHEN** the student presses "Add all", and then presses it again
- **THEN** the line "Added: 1." is gone when the request starts, and a danger banner with `role="alert"` under the language line reads "The dictionary is full. Delete words you no longer need, then try again." («Словарь заполнен. Удалите ненужные слова и повторите попытку.»)
- **AND** no further row is marked, the earlier mark stays, the other buttons are enabled again and focus goes back to "Add all"
- **AND** the banner goes when the second request starts and comes back with its answer

#### Scenario: web-item-wordlist/R3-S5 A course where the words cannot be added says so
- **GIVEN** the add answering 409 `TRANSLATION_NOT_APPLICABLE`, for example when the student's native language is the course's target language
- **WHEN** the student presses "Add" of a row
- **THEN** a danger banner with `role="alert"` reads "These words cannot be added to your dictionary for this course." («Для этого курса эти слова нельзя добавить в словарь.»)
- **AND** no row is marked, the add buttons are shown and enabled as before, and focus goes back to the pressed "Add"

#### Scenario: web-item-wordlist/R3-S6 A network or server failure offers "Try again"
- **GIVEN** the add failing with a network error, in a second run answering 500, and then a held request that answers 200
- **WHEN** the student presses "Add" of a row and then "Try again"
- **THEN** the alert "The words could not be added. Try again." («Не удалось добавить слова. Попробуйте ещё раз.») is shown with the secondary button "Try again", which takes focus, no row is marked and the add buttons are enabled
- **AND** "Try again" sends the same body again; while it runs the alert stays, "Try again" keeps its label and focus and is `aria-disabled="true"`, a further press of it sends nothing, and the add buttons of the list are disabled, none reading "Adding…"
- **AND** after the 200 the alert goes, the row is marked as R3-S1 says and focus is on its badge, and in a run that started with "Add all" focus is on "Add all"
- **AND** a retry that fails again keeps the alert with focus on "Try again", and a retry answered 409 replaces it with that refusal's banner, with focus on the add button whose request was repeated

#### Scenario: web-item-wordlist/R3-S7 A list that changed or is gone offers "Reload"
- **GIVEN** the add answering 400 `VALIDATION_FAILED` because the teacher removed the word, and in a second run 404 `NOT_FOUND`
- **WHEN** the student presses "Add" of that row and then "Reload"
- **THEN** the alert "This list changed or is no longer available. Reload the lesson." («Список изменён или больше недоступен. Загрузите урок заново.») is shown with the button "Reload", which takes focus, and no row is marked
- **AND** "Reload" reads the lesson again as the page's other "Reload" does, so the list shows its current words, and a closed lesson shows the not-available state
- **AND** while "Reload" runs the add buttons of the list are disabled

#### Scenario: web-item-wordlist/R3-S8 Nothing is kept after leaving, a reload or a new load of the lesson
- **GIVEN** a list with a marked row and a result line, and in a second run an add held
- **WHEN** the student reloads the page, or leaves and comes back, and in the second run the answer arrives after the student left or the lesson was loaded again
- **THEN** no row is marked and no line or banner is shown until a new add is answered, and no request is sent to find out what the dictionary holds
- **AND** the late answer changes nothing and moves no focus, and pressing "Add" for a word already there reports "Already in your dictionary: 1."

#### Scenario: web-item-wordlist/R3-S9 Keyboard, announcement, Russian and a phone, against the real backend
- **GIVEN** the real backend, a student with the native language `ru` and an open lesson of a course with the target language `en` holding a list in `ru`, the UI language `ru`, on `desktop-chromium`, `phone-chrome` and `phone-safari` (a Playwright test)
- **WHEN** the student adds one word with Enter and then "Add all" with Space
- **THEN** the words are in the student's dictionary, the first row's mark takes focus, and the status region, present before the answer, announces "Добавлено: 1." and then the line with the word already there
- **AND** after each answer focus is not on `<body>`, and at 360 CSS px there is no horizontal scroll and every add button is at least `--control-height` high for a touch pointer

#### Scenario: web-item-wordlist/R3-S10 Only the words the answer names are marked
- **GIVEN** a student's open page showing the words "aple" and "dog", after which the teacher saved the list as "apple" and "dog"; in a second run a list with the rows "House" and "house"; and in a third a list with the rows "Ёлка" and "елка" (component tests)
- **WHEN** the student presses "Add all" and the answer adds "apple" and "dog"; in the second run "Add" of "House", answered with "House" added; in the third "Add all", answered with "Ёлка" added and "елка" skipped
- **THEN** "dog" reads "In your dictionary", "aple" is not marked and keeps its "Add", "Add all" is not `aria-disabled` and has the focus again, and the line reads "Added: 2."
- **AND** the second run marks "House" only, and the third marks both rows: a word is matched exactly as stored, with no trimming and no folding of case or of ё and е

### Requirement: R4 A course without a target language has a list of terms

In a course known to have no target language the client SHALL show `wordlist` as "Term list": terms with definitions. Its Editor SHALL have no language select and a growing definition field of up to 500 characters, keep the `translationLanguage` its payload has and add none. Views SHALL keep a definition whole, with its line breaks and no translation line; adding is as in R3. On the lesson page a known answer holds; with none the word list stays.

#### Scenario: web-item-wordlist/R4-S1 The picker offers "Term list", and the first Save sends no language
- **GIVEN** the lesson page of a course with no target language (instruction language `en`), in the UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher picks "Term list" in the picker of an empty part, types "Force" as the term and "A push or a pull " as the definition and presses "Save"
- **THEN** the entry reads "Term list" with "Terms with definitions the student can add to the dictionary." («Список терминов», «Термины с определениями, которые ученик может добавить в словарь.»), last in the group "Material" with the `book` icon, and there is no "Word list"
- **AND** the pick sends no request and the editor, headed "Term list", shows no "Translation language" select and one row with "Term" and "Definition" («Термин», «Определение») empty
- **AND** "Save" sends exactly one `POST` with the type `wordlist` and the payload `{"words": [{"word": "Force", "translation": "A push or a pull "}]}`, with no `translationLanguage` key, nothing trimmed
- **AND** after the 201 the outline row reads "Terms, Force - A push or a pull" («Термины»), and the editor heading and the delete and move dialogs name the type as a term list, never "Word list" or "Vocab"

#### Scenario: web-item-wordlist/R4-S2 The rows of terms, their focus and their payload
- **GIVEN** the term list Editor with the rows "Force", "Mass" and "Time" and no stored language (a component test), in a second run with one row and in a third with 50 rows, in `en` and `ru`
- **WHEN** the teacher presses "Add term", then "Remove term" of the "Mass" row, then of the last row, and types a definition with a line break
- **THEN** the group "Terms" holds the hint "Up to 50 terms. A term is up to 100 characters, a definition up to 500." and the counter "Terms: n of 50" (Russian «Термины», «До 50 терминов. Термин — до 100 символов, определение — до 500.», «Терминов: n из 50»), and each definition is a multi-line field, each term a single-line one
- **AND** "Add term" appends an empty row and focuses its term input; a removal asks nothing, sends nothing and focuses the term input of the row that took its place, or of the row before
- **AND** with one row its "Remove term" is natively disabled, with 50 rows "Add term" is, mounting calls `onChange` zero times, and each change calls it with `{words}` alone, every row in order and as typed, the line break kept

#### Scenario: web-item-wordlist/R4-S3 A definition takes 500 characters and is never cut
- **GIVEN** the term list Editor with one row (a component test), UI language `en` and `ru`
- **WHEN** the definition holds 399, 400, 500 and then, pasted, 501 characters, and the term 79, 80 and 101
- **THEN** under the definition there is no counter at 399, "Characters: 400 of 500" in muted text at 400 and at 500, and "Characters: 501 of 500" in the danger colour with the alert icon at 501 (Russian «Символов: 400 из 500»); the term's counter is that of a word (R1-S6)
- **AND** the field keeps all 501 characters, has no `maxlength`, a shown counter describes it, and "Save" stays enabled

#### Scenario: web-item-wordlist/R4-S4 Backend errors of a term list
- **GIVEN** the term list Editor with three rows and `PATCH` answered 400 `VALIDATION_FAILED` with `payload.words[0].word` `REQUIRED`, `payload.words[1].word` `TOO_LONG`, `payload.words[1].translation` `REQUIRED` and `payload.words[2].translation` `TOO_LONG`; in later runs `payload.words` `REQUIRED`, `payload.words` `TOO_LONG` and `payload.translationLanguage` `INVALID_FORMAT`, in `en` and `ru` (component tests)
- **WHEN** the teacher presses "Save"
- **THEN** the first run shows "Enter the term.", "The term is longer than 100 characters. Shorten it.", "Enter the definition." and "The definition is longer than 500 characters. Shorten it." at their fields, each marked (`aria-invalid="true"`) and described by its message, focus on the first and no footer banner (Russian «Введите термин.», «Термин длиннее 100 символов. Сократите его.», «Введите определение.», «Определение длиннее 500 символов. Сократите его.»)
- **AND** the `payload.words` runs show "Add at least one term." and "A list holds at most 50 terms. Remove some." («Добавьте хотя бы один термин.», «В списке не больше 50 терминов. Удалите лишние.») under "Add term", with the footer banner (web-content-items R7-S13)
- **AND** `payload.translationLanguage`, which no field shows, gives the footer banner "Some of the entered values are not valid."; the typed text stays in every run

#### Scenario: web-item-wordlist/R4-S5 A stored list keeps its language, or its lack of one
- **GIVEN** in a course with no target language a stored `wordlist` item with `translationLanguage` `en` and two rows, and in a second run one with no `translationLanguage` (component tests)
- **WHEN** the teacher opens the item, changes only the title and saves, then changes a definition and saves
- **THEN** opening it sends nothing and leaves the note "Saved", and no select and no text shows the language
- **AND** the first `PATCH` body is `{"version": 1, "title": "<the typed title>", "payload": <the stored payload>}` and the second holds `{"translationLanguage": "en", "words": [...]}` with the other row as stored; in the second run both payloads have no `translationLanguage` key
- **AND** each definition field's `lang` is `en` in the first run, the stored language, and the course's content language in the second

#### Scenario: web-item-wordlist/R4-S6 A definition of 500 characters is whole in every view
- **GIVEN** in a course with no target language a list whose first row is "Force" with the definition `**bold** <b>x</b> $x^2$ [link](https://example.com)`, a line break and "Unit: newton.", followed by rows with a definition of 500 characters with spaces and one of 500 without a space (component tests)
- **WHEN** it is shown in the Editor, in "How students see it", on the preview page, on the student's lesson page and in the outline row
- **THEN** the text of each definition in each view is the stored string exactly, with nothing left out and no ellipsis added, the Editor's definition fields have no `maxlength`, and in the three read views each definition carries the line break mark `data-lines` (what only a browser sees, that nothing is cut on screen, is R4-S14)
- **AND** the markup is shown character for character, with no bold text, no `b` element, no formula and no link, and the outline row reads "Terms, Force - **bold** <b>x</b> $x^2$ [link](https://example.com)", the first line alone

#### Scenario: web-item-wordlist/R4-S7 The student reads terms with their definitions
- **GIVEN** a student's lesson of a course with no target language (instruction `ru`) with a list holding "Сила" / "Мера взаимодействия тел.\nЕдиница: ньютон." and "g" / a definition of 500 characters, with no language, and in a second run a list with `translationLanguage` `en`, in the UI language `en` and `ru` (component tests)
- **WHEN** the lesson page is shown
- **THEN** each term is followed by its definition in stored order, each definition's text is the stored string, its line break included, each definition and no term carries the line break mark `data-lines`, and no "Translation:" line stands
- **AND** each definition has `lang` `ru`, the course's content language, in the first run and `en`, the stored language, in the second
- **AND** each row has "Add" and the list "Add all", and no request is sent until one is pressed

#### Scenario: web-item-wordlist/R4-S8 The student adds terms to the dictionary
- **GIVEN** a student's lesson with a term list of "Force", "Mass" and "Time", "Mass" saved before; the add answering 200, and in a second run failing with a server error, in `en` and `ru` (component tests)
- **WHEN** the student presses "Add" of "Force", and then "Add all"
- **THEN** the bodies are `{"words": ["Force"]}` and `{"all": true}`, and before "Add all" is answered "Mass" is not marked
- **AND** after the answer with "Force" and "Mass" skipped and "Time" added, every row reads "In your dictionary" and the line reads "Added: 1. Already in your dictionary: 2.", as in R3-S2
- **AND** the failed run shows "The terms could not be added. Try again." («Не удалось добавить термины. Попробуйте ещё раз.») with "Try again", as in R3-S6; a full dictionary shows the text of R3-S4

#### Scenario: web-item-wordlist/R4-S9 The teacher's views of a term list have no add action
- **GIVEN** a saved term list in a course with no target language (component tests)
- **WHEN** the teacher sees it on the live lesson page, on the lesson preview page and in "How students see it"
- **THEN** each shows the terms and definitions, each definition's text as stored with its line breaks and with the mark `data-lines`, and no translation line, even for a stored language
- **AND** none has "Add", "Add all" or another button of the item, and no add request is sent

#### Scenario: web-item-wordlist/R4-S10 A course that is not known is never treated as one without a language
- **GIVEN** a course with no target language with a stored list with no language and a definition of 250 characters with a line break; the teacher's course request fails (lesson page, preview page, live page), and the student's course list is held, in a second run fails, and in a third does not hold the course (lesson page, live page) (component tests)
- **WHEN** each page shows the list, and the teacher opens the picker and the item
- **THEN** the picker offers neither "Word list" nor "Term list", the row reads "Vocab", and the Editor is the word list's: the select with no language, the hint and counter with 200 ("Characters: 250 of 200")
- **AND** the views look as a word list: the definition has no mark `data-lines`, so its line break shows as a space, and the student's page has "Add" and "Add all" with the word list's messages

#### Scenario: web-item-wordlist/R4-S11 A later failed course request keeps the known answer
- **GIVEN** the lesson page at 80rem and wider, in the UI language `en`, of a course with no target language (instruction language `ru`) whose lessons request failed, the course and parts answered and a term list open; the course request of "Try again" is held (a component test)
- **WHEN** the teacher presses "Try again", types in "Term 1" while it runs, and the course request then fails while the lessons answer
- **THEN** the same term list Editor stays with its typed text and focus, the rows read "Terms", and the picker still offers "Term list" and no "Word list"
- **AND** each term and definition field keeps `lang` `ru`, the course's content language, not the UI language

#### Scenario: web-item-wordlist/R4-S12 A course answer that arrives late changes the look and keeps the state
- **GIVEN** a student's lesson page with a term list whose course list request is held, so the list looks as a word list; "Add" of one row answered, "Add" of another held, and focus on the badge of the answered row (a component test), and in a second run the same on the student's live page
- **WHEN** the course list answers with no target language, and then the held add answers
- **THEN** the list takes the look of a term list, the same element as before: the first mark, the result line, the busy button and the focus stay
- **AND** the held answer then marks its row and reports its counts
- **AND** in four further runs, on the lesson page at 80rem and wider whose course and lessons requests failed, with the parts answered and a stored list of two rows with no language open at its address: the teacher changes the second row's definition in the word list Editor, in the second of them also chooses "Russian" in "Translation language", presses "Try again" with the course request held, types on in that definition and selects some characters inside its text; in the third the focus is then on "Translation language", in the fourth in the second row's term input. After the course answers with no target language and the lessons answer, the Editor is the term list's with the typed text, and in no run is the focused element (`document.activeElement`) the body
- **AND** in the first two runs the focused element is the second row's definition field, with the selection start and end it had, not at the end of the text; in the second run the next typed character then lands there, in place of the selected characters
- **AND** in the third run the focused element is the first row's term field, and in the fourth it is the same term input element as before the answer
- **AND** "Save", pressed then with no further edit (in the first run nothing is typed after the answer), sends in the first of these runs exactly `{"version": 1, "title": "<the item's title>", "payload": {"words": [<every row as typed>]}}`, with no `translationLanguage` key, and in the second the same with `"translationLanguage": "ru"` in the payload, which no select or text shows

#### Scenario: web-item-wordlist/R4-S13 The keyboard works without the language select
- **GIVEN** the term list Editor with two rows (a component test)
- **WHEN** its controls are read in order, and focus follows "Add term" and "Remove term"
- **THEN** the tab order from the Title field is term 1, definition 1, "Remove term 1", term 2, definition 2, "Remove term 2", "Add term", then the footer, with no select and no `tabindex` above 0
- **AND** the term is a native single-line input of the form, so Enter saves and adds no row, the definition is a native multi-line field with no key handler, so Enter makes a line and Tab leaves it, and focus moves as R4-S2 says

#### Scenario: web-item-wordlist/R4-S14 Terms in Russian and English on a 360 px screen, against the real backend
- **GIVEN** the real backend, a teacher and a student of a course with no target language, on `desktop-chromium`, `phone-chrome` and `phone-safari`, in the UI language `en` and `ru`, at 360 CSS px, and a course with the target language `en` holding a word list whose translation has a line break (a Playwright test)
- **WHEN** the teacher adds a term list by keyboard with a term of 100 characters without a space and a definition of 500 characters with a line break, saves and reloads, and the student adds one term with Enter and then "Add all" with Space
- **THEN** Tab and Enter act as R4-S13 says, the saved rows are there after the reload, and the student's page shows both terms and definitions and marks every row
- **AND** on the student's page the rendered text of the definition holds its line break, and neither a definition nor its row has content beyond its box in either direction or ends in an ellipsis, while the word list's translation renders its line break as a space
- **AND** where the browser supports `field-sizing` the definition field has no inner scroll, and no page has a horizontal scroll or a covered button
