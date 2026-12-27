# Spec Delta

## ADDED Requirements

### Requirement: R13 A student practises terms by course

The practice page SHALL also offer each term group of `vocabulary` R13 as a choice, after the language pairs, and practise the chosen one, named by its `groupId` alone: "Choose the definition" and "Type the term", with term texts and the definition shown and sent unchanged. An answer SHALL count only for the entry and choice shown. A student of words only (no term group received since the page was opened) SHALL see no change but the second read of R6-S6.

#### Scenario: web-vocabulary/R13-S1 A student of words only sees and sends nothing new
- **GIVEN** a student whose term read answers no group and whose word reads answer the pairs `en`-`ru` and `ru`-`en`, in `en` and `ru`
- **WHEN** the student opens the page, starts a session of each mode, answers every task, presses "Practise again", and in a further run presses "Start" when the chosen pair is gone
- **THEN** the requests are, in order and no other: the two of R6-S6, the batch of R6-S7, one answer per task and the batch of R8-S3; neither the courses nor a `kind=TERM` batch of a group is read
- **AND** the select is "Languages" with today's options, the mode, task, feedback, skipped and summary texts and the focus are those of R6-R8
- **AND** the gone pair gives the start view of R6-S13 with no line in the status region

#### Scenario: web-vocabulary/R13-S2 Language pairs and term groups are one list of choices
- **GIVEN** pairs `en`-`ru` and `ru`-`en`, and in this order the term groups "Physics" (1 term, 0 learned), "Physics" (3, 1), one with `course` null (5, 0) and another with `course` null (4, 2), and in further runs: no pair and one group; one pair and one null group; in `en` and `ru`
- **WHEN** the page is shown
- **THEN** a select "What to practise" («Что тренировать») has the pairs in the order received and then the groups in the order received, the first choice selected
- **AND** the group options read "Physics (1 term, 0 learned)", "Physics (3 terms, 1 learned)", "Other terms 1 (5 terms, 0 learned)" and "Other terms 2 (4 terms, 2 learned)", in `ru` "1 термин, выучено 0", "3 термина, выучено 1" and «Другие термины 1 (5 терминов, выучено 0)»
- **AND** with no pair the only group is chosen, with no select and with "Start", never "No words to practise yet."
- **AND** a single null group is named "Other terms" («Другие термины»), with no number

#### Scenario: web-vocabulary/R13-S3 Start and Practise again ask for the chosen choice only
- **GIVEN** a pair, two groups of different courses both titled "Physics" that both hold the term "Force" with different definitions, and two groups with `course` null
- **WHEN** the student chooses each choice in turn and presses "Start", answers, ends the session and presses "Practise again", with a batch that lists the groups in another order
- **THEN** a group's "Start" and "Practise again" send exactly `mode`, `kind=TERM` and its `groupId`, and a pair's send `mode`, `sourceLanguage` and `translationLanguage` only
- **AND** every task, option and summary row comes from the answer to that request, and the start view afterwards has the same choice selected
- **AND** a group's answer changes the numbers of the groups only and a pair's those of the pairs only
- **AND** the mode radios of a group read "Choose the definition" («Выбрать определение») and "Type the term" («Написать термин»), those of a pair are as today, and changing the choice keeps the selected mode

#### Scenario: web-vocabulary/R13-S4 A batch for another group is not shown
- **GIVEN** the start view with a group chosen, in separate runs: an answer with another `groupId`; with none; with no `groups`; a group without `groupId`; a `CHOOSE` task with three options
- **WHEN** the student presses "Start"
- **THEN** no task is shown, and the error alert and "Try again" of R6-S12 are shown, with the choice kept

#### Scenario: web-vocabulary/R13-S5 A term task in both modes
- **GIVEN** a group of a course with instruction language `ru`, a batch of each mode, in `en` and `ru`
- **WHEN** the student starts a session, in `TYPE` presses "Check" with an empty field, and then answers
- **THEN** a `CHOOSE` task shows the term and four definitions, and a `TYPE` task the definition and the field "Your answer"
- **AND** the empty "Check" sends nothing and shows "Type the term." («Напишите термин.»)
- **AND** the answer goes as `{"mode","answer"}` to the task's entry, and "Expected: <expected>" shows the definition (`CHOOSE`) or the term (`TYPE`)
- **AND** the term, the definitions, the field and the expected text have `lang="ru"`

#### Scenario: web-vocabulary/R13-S6 The language of a term comes from its course and is never waited for
- **GIVEN** a term group of a course with instruction language `ru` and one of a course with `en`, and `GET /api/student/courses`, in separate runs: held, then answered; failed; answered without the group's course; answered with `instructionLanguage` null; and a group with `course` null
- **WHEN** the page is shown and a session of the group is started
- **THEN** the courses are read once, and the start view and the tasks appear and work while that read is held
- **AND** after it answers, the texts of R13-S5 have the `lang` of their own course
- **AND** in the other runs they have no `lang`, and nothing about the read is shown

#### Scenario: web-vocabulary/R13-S7 A late answer counts in no other session
- **GIVEN** two groups holding the same term under different entries, and in the first a `CHOOSE` answer held
- **WHEN** the student presses the option twice, presses "End session", starts the other group, the held answer arrives, and the student then answers its first and second tasks
- **THEN** the first press alone sent a request, to the first group's entry
- **AND** the late answer changes nothing on the page and moves no focus
- **AND** each later answer goes to the entry of the shown task, and the summary counts only these two

#### Scenario: web-vocabulary/R13-S8 A failed answer is not shown as counted
- **GIVEN** a term session with one right answer, and the second answer failing with a 500, in each mode
- **WHEN** the student presses "Try again", which fails again, and then "End session"
- **THEN** each failure shows the alert of R7-S11 and no feedback
- **AND** the summary reads "1 of 1 correct" and the second term is in no list

#### Scenario: web-vocabulary/R13-S9 A definition is never changed
- **GIVEN** definitions of 500 characters, and definitions with leading and trailing spaces, double spaces, quotes, `**`, `<b>` and `$x \cdot x$`
- **WHEN** they are the prompt, the options, the chosen answer, the expected text and the rows of the summary, in both modes
- **THEN** the text of the card, of each option, of the feedback and of each summary row is the received string, character by character
- **AND** the sent answer of a chosen option is exactly that string

#### Scenario: web-vocabulary/R13-S10 Long definitions fit a phone
- **GIVEN** (Playwright) a term of 200 characters and definitions of 500, with and without spaces, in `en` and `ru`
- **WHEN** the start view, the task and feedback of both modes and the summary are shown 360 CSS px wide
- **THEN** every text wraps with nothing truncated or clipped, and there is no horizontal page scroll
- **AND** a definition as prompt or option has regular weight and the body size, its digit at its first line, and the term keeps the size and weight of a word
- **AND** "Check" and "Next" are reachable above the tab bar

#### Scenario: web-vocabulary/R13-S11 Too few definitions, and all terms learned
- **GIVEN** a chosen group, in separate runs: 409 `NOT_ENOUGH_ENTRIES` to "Start", to an answer and to "Practise again"; and a group with `learned` equal to `total`, in `en` and `ru`
- **WHEN** the answer arrives, or the page is shown
- **THEN** the 409 runs give what R6-S10, R7-S15 and R8-S5 give, the hint reading "There are fewer than 4 different definitions here." («Здесь меньше 4 разных определений.»), and choosing another choice enables the first mode again
- **AND** the learned group shows "All terms learned." («Все термины выучены.») instead of the mode choice and "Start", the select staying

#### Scenario: web-vocabulary/R13-S12 The chosen choice is gone
- **GIVEN** the chosen group's terms are all deleted, so that the answer has no tasks and no such group, in separate runs: on "Start" and on "Practise again"; with other choices left and with one left; and a chosen pair gone for a student who has, or had, a group; in `en` and `ru`
- **WHEN** the answer arrives
- **THEN** the start view has the first choice of the list selected, the h1 has focus, and the status region that was already on the page reads "What you chose is no longer in your dictionary. Now selected: <name>." («Выбранного больше нет в словаре. Сейчас выбрано: <name>.»), with the pair or the course name without its counts, also when one choice is left and there is no select
- **AND** no task of another choice is started, and the line goes when the student changes the choice or the mode or presses "Start"
- **AND** in a further run, where the group's course is unassigned or deleted and the group comes with `course` null, the same group stays chosen, named "Other terms", with its task and no line

#### Scenario: web-vocabulary/R13-S13 Nothing is left to practise
- **GIVEN** a student for whom a term group was received, whose chosen choice and every other are gone, on "Start" and on "Practise again", in `en` and `ru`
- **WHEN** the answer arrives
- **THEN** the page reads "Nothing to practise yet." («Пока нечего тренировать.») with the link "Open the dictionary", the h1 focused and no line
- **AND** "No words to practise yet." is never shown to a student who has, or had, a term

#### Scenario: web-vocabulary/R13-S14 A deleted term is skipped with a term line
- **GIVEN** a term session, in separate runs: an answer 404 with tasks left; the last task after other answers; every task 404 with no answer
- **WHEN** the 404s arrive
- **THEN** the line reads "The previous term was deleted, so it was skipped." («Предыдущий термин удалён, поэтому пропущен.») in the one status region, with the focus of R7-S13 and R7-S14
- **AND** in the last run both requests of R6-S6 are sent again, the line stays a term line, the first choice is selected and no second line is shown

#### Scenario: web-vocabulary/R13-S15 The summary of a term session
- **GIVEN** a session of a group, in each mode and in `en` and `ru`, with one term learned and one missed
- **WHEN** the summary is shown and the student presses "Practise again"
- **THEN** it has "Learned in this session" and "Missed terms" («Термины с ошибками»), each row the term first and then its definition
- **AND** a batch of the same mode and group is loaded and its first task shown

#### Scenario: web-vocabulary/R13-S16 Practise on the dictionary page needs any entry
- **GIVEN** a student, in separate runs: with terms and no word; with `total` 0 and only courses without a target language; with `total` 0 and courses of both kinds; with a search active; in `en` and `ru`
- **WHEN** the dictionary page is shown
- **THEN** with `total` above 0 or an active search "Practise" is the link
- **AND** with `total` 0 it is natively disabled, described by "Add a term to start practising." («Чтобы начать тренировку, добавьте термин.») with term courses only and by "Add a word or term to start practising." («Чтобы начать тренировку, добавьте слово или термин.») with both
- **AND** no request but the list, with `kind=ALL`, and the courses decides it

#### Scenario: web-vocabulary/R13-S17 Terms are practised against the real backend
- **GIVEN** (Playwright against the real backend) a student with a course without a target language and four terms with different definitions, in `en` and, 360 CSS px wide, in `ru`
- **WHEN** the student presses "Practise", answers a session of "Choose the definition" right and then one of "Type the term"
- **THEN** each session ends with the summary that counts 4 of 4
- **AND** at 360 CSS px there is no horizontal scroll in any step

### Requirement: R12 Terms by course on both dictionary pages

Both dictionary pages SHALL list words and terms (`kind=ALL`) and show, add, edit, delete and import a `TERM` with term texts. A term without a lesson SHALL stand under its course, a definition SHALL never be cut, and a course without a target language SHALL be offered. A student of words only (no such course, no term shown) SHALL see no change.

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
- **GIVEN** a list with a teacher's term, with an example and practice null, a learned term and a word, in `en` and `ru`
- **WHEN** the page is shown and the student opens the term's "Delete"
- **THEN** the teacher's term's row has the term, the badge, the definition and the example, the last three texts with `lang` equal to `sourceLanguage`, no marker and no language pair
- **AND** the learned term's row has the marker "Learned"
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

#### Scenario: web-vocabulary/R12-S20 A term against the real backend
- **GIVEN** (Playwright against the real backend) a student with a course with no target language and an empty dictionary, in `en` and in `ru`, the second 360 CSS px wide
- **WHEN** the student adds a term, edits its definition, reloads the page and deletes it
- **THEN** the term is listed under the course title with its definition, the new definition is shown also after the reload, and then the empty text
- **AND** at 360 CSS px the page has no horizontal scroll in any step

## MODIFIED Requirements

### Requirement: R6 A student starts a practice session

`/student/vocabulary/practice`, for students only, SHALL show the h1 "Practice", a way back to the dictionary, a choice of mode ("Choose the translation" or "Type the word"; terms: R13), a select when there is more than one language pair or term group, and "Start", with loading, load-error, no-words and all-learned states. The dictionary page SHALL have a "Practise" button that opens it, disabled with nothing to practise. "Dictionary" SHALL stay the current navigation item on the route.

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
- **GIVEN** a practice response with the pairs `en`-`ru` (12 words, 3 learned) and `ru`-`en` (1 word, 0 learned) and the default pair `en`-`ru`, and in a second run one pair only; the term read answers no group
- **WHEN** the student opens the page
- **THEN** exactly two requests are sent, neither waiting for the other: `GET /api/student/vocabulary/practice?mode=TYPE` and `GET /api/student/vocabulary/practice?mode=TYPE&kind=TERM`, and "Loading…" stays until both have answered
- **AND** the radios "Choose the translation" (selected) and "Type the word" stand in a group named "Mode", with a primary "Start"
- **AND** with two pairs a select "Languages" above them has `en`-`ru` chosen and the options "English – Russian (12 words, 3 learned)" and "Russian – English (1 word, 0 learned)", and with one pair there is no select

#### Scenario: web-vocabulary/R6-S7 Start loads a batch of the chosen mode and pair
- **GIVEN** the start view with two pairs, the second pair chosen, and the batch response held
- **WHEN** the student presses "Start" twice, with "Choose the translation" and in a second run with "Type the word"
- **THEN** one request is sent with the chosen `mode` and both languages of the chosen pair
- **AND** focus moves to the h1, and meanwhile "Start" reads "Loading…", is natively `disabled` and has `aria-busy="true"`, and the mode radios and the select are disabled
- **AND** when the response arrives the first task of it is shown

#### Scenario: web-vocabulary/R6-S8 A dictionary with no words
- **GIVEN** a response with `pairs` `[]` and a term read with no group, in `en` and in `ru`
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
- **GIVEN** one of the two requests of R6-S6, in separate runs the word one and the term one, is held and then fails with a network error, a 500 or a body that is not a batch of its kind, the other answering with words or with a term group
- **WHEN** the student opens the page and presses "Try again"
- **THEN** "Loading…" is shown while held, and then the alert "Your practice could not be loaded." (Russian «Не удалось загрузить тренировку.») with a secondary "Try again", and no form
- **AND** "Try again" sends both requests again, and while the retry is pending the button has `aria-disabled="true"`, keeps focus and sends no further request
- **AND** a successful retry shows the start view and focuses the h1, and a failed one keeps the alert and the button
- **AND** in a further run, where the word read is still held when the term read fails, its answer arriving after a successful retry changes nothing on the page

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

A session SHALL be one batch, shown one numbered task at a time: the word with four translations, or the translation with a field for the word (terms: R13). Answers SHALL go to `POST /api/student/vocabulary/{id}/practice` as given, and the result SHALL be shown as icon and text and announced. The student SHALL be able to answer by keyboard, retry a failed answer and end the session at any time. A repeat of a held Enter or Space SHALL do nothing on the page. Focus SHALL never fall to the body.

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
- **AND** in the second no summary is shown: the h1 gets focus before the question goes, the two requests of R6-S6 are sent again with "Loading…" meanwhile, and then its start view is shown with the line and the h1 still focused, or, when the request fails, the load error of R6-S11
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

After the last task, or "End session", with at least one answer given, the page SHALL show how many answers of those given were right, the words or terms learned in the session, those missed with what was expected, "Practise again" (a new batch of the same mode and pair or term group) and "Back to the dictionary".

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

## REMOVED Requirements

### Requirement: R12 Terms by course on the dictionary pages

**Reason**: its transitional rule of "Practise" and the scenarios R12-S17, R12-S18 and R12-S19 end with term practice, and `openspec` does not let a MODIFIED block drop a scenario.

**Migration**: "R12 Terms by course on both dictionary pages" below keeps R12-S1 to R12-S16. The ids S17 to S19 are not used again.
