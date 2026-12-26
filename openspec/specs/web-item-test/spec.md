# web-item-test Specification

## Purpose
The Multiple choice item (type `test`) in the web client: the teacher's questions editor, where
1 to 25 questions with a text, the "Several answers are correct" checkbox and 2 to 10 options
with a mark and a text are typed, moved and removed, the check before Save and the backend 400
shown under the input of its question or option, the interactive view where a student picks
options with native radios or checkboxes in the item preview, the lesson preview and the student
page, the result marked in place at each question on the student page and as rows on the teacher's
page, and the item's row in the lesson outline, in English and Russian, on desktop and phones,
and by keyboard.

## Requirements

### Requirement: R1 The Multiple choice type and its questions editor

The client SHALL register the item type `test` ("Multiple choice", short name "Test") as the fifth registry entry (after Matching), in the picker group "Questions" (before Matching in the picker). Its `Editor` lists 1 to 25 questions, each with a text, the checkbox "Several answers are correct" and 2 to 10 options (a mark, a text, Remove; no mark while the item is unchecked, R7). It emits `{questions, unchecked}` on each change, never on mount, texts as typed. A new item opens as a draft.

#### Scenario: web-item-test/R1-S1 The test entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the entry of the code `test` is read and its functions are called
- **THEN** it is the fifth entry of the registry (index 4), after Theory, gap fill, the list choice and Matching, which stays the fourth entry (web-item-matching R1), and the picker lists it before Matching because the picker takes its order from the catalogue, its names are the keys `items.types.test.short`, `.full` and `.description` of the catalogue ("Test", "Multiple choice", "Questions with one or more right options."; «Тест», «Тест с вариантами», «Вопросы с одним или несколькими верными вариантами.»), and its icon is `tTest`
- **AND** `initialPayload("en")` and `initialPayload("ru")` return `null`, and `draftPayload("en")` and `draftPayload("ru")` return `{"questions": [{"text": "", "multiple": false, "options": [{"text": "", "correct": false}, {"text": "", "correct": false}]}], "unchecked": false}`, a new object on each call
- **AND** the entry has an `AnswerResult`, no `answerBody` and no `check`: the student's answer and result are the requirements R5 and R6 of this capability (#533)

#### Scenario: web-item-test/R1-S2 The editor is a labelled group of question blocks with named controls
- **GIVEN** a selected test item with the question 1 "Which word is a verb?" (`multiple` false; options "run" marked, "table", "blue") and the question 2 "Pick the colours" (`multiple` true; options "red" marked, "dog", "blue" marked), UI language `en`, and in a second run a Russian course and the UI language `ru` with the question 1 «Выберите глагол» (options «бежать» marked, «стол», «синий») and the question 2 «Выберите цвета» (`multiple` true; «красный» marked, «собака», «синий» marked) (a component test)
- **WHEN** the editor is shown
- **THEN** below the Title field there is a group named "Questions" («Вопросы») with a muted `--text-small` hint above the questions that reads "Add 1 to 25 questions. Each has 2 to 10 options: mark the correct ones. A question is up to 500 characters, an option up to 100." (Russian «Добавьте от 1 до 25 вопросов. В каждом от 2 до 10 вариантов: отметьте верные. Длина вопроса до 500 символов, варианта до 100.»), and the group is described by the hint
- **AND** the questions are the items of one ordered list in the stored order, each `<li>` holding one inner element with `role="group"` (the `<li>` keeps its list-item role, so the list owns only list items) named by its level-3 heading "Question 1" («Вопрос 1»), "Question 2" (the editor's item title is level 2), with no card and no indent
- **AND** each question holds a text area named "Question 1, text" («Вопрос 1, текст») with the stored text, two rows, resizable vertically, carrying the content language as `lang`, with no `maxlength`, whose label is visually hidden; the muted word buttons "Up", "Down" and "Remove question" named "Up: Question 1", "Down: Question 1" and "Remove question 1" (Russian «Вверх: Вопрос 1», «Вниз: Вопрос 1», «Удалить вопрос 1»); and the native checkbox "Several answers are correct" («Верно несколько ответов»), unchecked for the question 1 and checked for the question 2
- **AND** under a muted heading row "Correct" and "Option" («Верный», «Вариант»), hidden from assistive technology, each option is a row of three controls: a native mark named "Question 1, option 1 is correct" («Вопрос 1, вариант 1 верный»), a radio in the question 1 and a checkbox in the question 2, checked as stored; a single-line text input named "Question 1, option 1" holding the stored text and carrying the content language, with no `maxlength`; and the icon button `close` named "Remove option: run" («Удалить вариант: бежать») whose tooltip reads "Remove option" («Удалить вариант»)
- **AND** an option whose text is empty or blank has the Remove name "Remove option: Question 1, option 2" (Russian «Удалить вариант: Вопрос 1, вариант 2»), the numbers in place of the text
- **AND** under the options stand the quiet button "Add option" («Добавить вариант») with the `plus` icon, in the question 1 the muted word button "Clear correct option" («Снять отметку») after it (not in the question 2, whose marks are checkboxes), and the counter "Options: 3 of 10" («Вариантов: 3 из 10»); under the last question stand the quiet button "Add question" («Добавить вопрос») with the `plus` icon and the counter "Questions: 2 of 25" («Вопросов: 2 из 25»); the Title field, the footer and the preview area are those of the Theory editor

#### Scenario: web-item-test/R1-S3 An option row stays on one line at every width, and focus rings never touch a neighbour
- **GIVEN** a test item of two questions in which one option holds a word of 100 letters with no space, in the editor of a single column at 1280 CSS px, in a second run at 360 CSS px, in a third run with the UI language `ru` at 360 CSS px, and in a fourth run at 1600 CSS px on `desktop-chromium` only with the tree shown, where the editor is the two-column one (a browser test); the form column is the one measured for web-item-matching/R1-S3 (its rows list about 296 CSS px at 360, 419.5 at 1600 with the tree shown, 551 at 1280 and 579.5 or more at 1920), so no measured width splits the row
- **WHEN** the editor is shown
- **THEN** in every run each option row is one line, in a grid of the mark, the text input and Remove (`auto minmax(0, 1fr) auto`), the input taking the rest of the width and scrolling a long text inside itself, and the heading row "Correct" and "Option" is shown at every width; no container query and no stacked row exist
- **AND** the heading row and the option rows of a question are rows of one grid (the rows are subgrids of the options list), so the first column is as wide as the wider of the mark and the word "Correct" («Верный» in `ru`) and the second is the input's: in every run the left edge of the heading text "Correct" equals the left edge of the native box of the marks (the input's own box, not its label, which starts half of `--row-action-size` less `--icon-size` further left) and the left edge of "Option" equals the left edge of the typed text of the text inputs (the input's edge plus `--space-group` plus `--border-width`, as matching's headings), each within 1 CSS px, so the headings stand over what they name in `en` and in `ru` at a mouse and at a touch pointer
- **AND** the mark is a `<label>` of `--row-action-size` that holds the native input as one hit target with no dead zone (a click anywhere on it changes the mark), the input has the box size `--icon-size` and `accent-color` `--color-accent`, "Several answers are correct" is a label of the same kind, and "Up", "Down", "Remove question", "Remove option" and "Clear correct option" are at least `--control-height` high for a touch pointer (`--row-action-size` for the icon button and the mark with a mouse); the native box of a mark or of "Several answers are correct" stands centred on the first text line of its label (one line for a mark, whose label has no text), and the "Questions" group and each question's options list have `min-inline-size: 0`, so a 100-letter word never widens them
- **AND** the controls do not touch each other: the mark, the input and Remove are `--space-inline` apart, "Add option" and "Clear correct option" are `--space-button-gap` apart and `--space-group` from the counter, "Up", "Down" and "Remove question" of the head are `--space-button-gap` apart (`--space-inline` between wrapped lines), the buttons do not touch the text area or the inputs, the native boxes are inset like text, and the focus ring of each control (2px with the offset of 2px) is complete and stays inside its own label or in the gap, never touching the input or Remove beside it, and the ring of "Clear correct option" never touches "Add option" or the counter
- **AND** the head of a question (heading and three word buttons) wraps under the heading when it does not fit, questions are separated by a `--color-divider` top edge with `--space-section` of padding, and the page has no horizontal scroll at 360 CSS px

#### Scenario: web-item-test/R1-S4 The counters follow the lists, and the limits are native disabled controls
- **GIVEN** the editor of R1-S2 over an item with one question of two options, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the editor is shown (state A), then "Add option" is pressed until the question has 10 options (state B), "Add question" is pressed until 25 questions stand (state C), and then "Remove option" is pressed once and "Remove question" is pressed once and confirmed in its dialog (state D)
- **THEN** in state A the counters read "Questions: 1 of 25" and "Options: 2 of 10", "Remove question" and both "Remove option" buttons are natively `disabled`, and "Up" and "Down" are `disabled` (one question)
- **AND** in state B "Add option" is natively `disabled` with the disabled opacity, the counter reads "Options: 10 of 10" (Russian «Вариантов: 10 из 10») in the same look as before, and every "Remove option" is enabled; in state C "Add question" is natively `disabled` and the counter reads "Questions: 25 of 25" («Вопросов: 25 из 25»); "Up" of the first question and "Down" of the last are `disabled` at every moment
- **AND** in state D "Add option" and "Add question" are enabled again and the counters read one less; a disabled control shows no tooltip, and the counters are in tabular figures, are no live region and have no `role`, so nothing is announced when they change
- **AND** no key adds a question over 25 or an option over 10, since the controls are disabled

#### Scenario: web-item-test/R1-S5 Typing emits the questions as typed, mounting emits nothing
- **GIVEN** the editor of R1-S2 over a saved item with no unsaved changes (a component test)
- **WHEN** it mounts, then the teacher types "s" at the end of the text of option 1 of question 1 and deletes it again, then replaces that option's text with `go ` (a trailing space), types a line break and a second line into the text of question 1, and sets option 2 of question 1 to `go`
- **THEN** the mount calls no `onChange` and the note reads "Saved" with "Discard" disabled; each typed or deleted character calls `onChange` once with `{"questions": [...], "unchecked": false}` holding every question as `{"text", "multiple", "options": [{"text", "correct"}]}` in order, `multiple` and `correct` always booleans, so after the first "s" the note reads "Unsaved changes", and after the deletion the payload equals the saved one, the note reads "Saved" and "Discard" is disabled again
- **AND** the texts are stored as typed: `go ` with its space, the line break kept, the same text in two options allowed to be typed (R2-S2 marks it at Save), with nothing trimmed, case-folded or normalised, and no question or option is dropped or reordered by typing

#### Scenario: web-item-test/R1-S6 A mark is a radio, or a checkbox when several answers are correct or several marks stand, and the payload stays consistent
- **GIVEN** the editor of R1-S2 over the item of R1-S2, a component test and, for the keys, a browser test
- **WHEN** the teacher picks option 3 ("blue") of question 1, then switches "Several answers are correct" of question 1 on, then marks option 2 ("table") and unmarks option 3, and in the browser test presses ArrowDown and Tab inside the radio group of question 1
- **THEN** after the first pick option 3 is marked and option 1 is not (a radio moves the mark), `onChange` is called once with `correct` true only for "blue", and the radios of question 1 have one `name` that is not the name of the radios of any other question
- **AND** after "Several" is switched on the three marks of question 1 become checkboxes in place (the same rows, the focus staying on the checkbox "Several answers are correct" and the typed texts kept), the payload has `"multiple": true` and the marks as they were, and two options can then be marked and unmarked on their own, each change one `onChange` with the booleans
- **AND** in the browser the radio group is one Tab stop (the marked radio, or the first when none is marked) and ArrowDown moves the mark to the next option and changes it once, as native radios do, with no key handler of the page; a checkbox mark is one Tab stop of its own
- **AND** one rule gives the kind of the marks of a question: checkboxes when `multiple` is true or two or more of its options are marked (only a corrupt stored payload has the second case, R2-S6), radios otherwise; "Clear correct option" is shown only while the marks are radios
- **AND** the editor never emits a payload with two or more `correct` true and `multiple` not true: every change that would produce one is R1-S8

#### Scenario: web-item-test/R1-S7 "Clear correct option" unmarks a radio question and moves focus to its first option
- **GIVEN** the editor of R1-S2 over a question of radio marks with "blue" marked, then the same question with nothing marked, in a third run a question with "Several answers are correct" checked, and in a fourth run a question with two options marked and "Several answers are correct" unchecked (the corrupt stored state of R2-S6) (a component test)
- **WHEN** the teacher presses "Clear correct option" of the question
- **THEN** with "blue" marked the button is enabled and, once pressed, no option of the question is marked, `onChange` is called once with every `correct` false, and focus is on the text input of the question's first option ("Question 1, option 1"), not on `<body>` and not on the button, which is now natively `disabled`
- **AND** with nothing marked the button is natively `disabled` from the start with no tooltip, and in the third and fourth runs no "Clear correct option" button is shown (the marks are checkboxes, which the teacher unchecks)
- **AND** the button stands in the options Add row after "Add option" and before the counter, is a muted word button that does not touch its neighbours with its focus ring (R1-S3), carries its name inside the question's group, and sends no request

#### Scenario: web-item-test/R1-S8 Switching "Several answers are correct" off keeps the first mark and says so
- **GIVEN** the question 2 of R1-S2 ("Pick the colours": "red" and "blue" marked, "dog" not), and in further runs the same question with one option marked and with none marked, UI language `en` and in a second set of runs `ru` (a component test with fake timers)
- **WHEN** the teacher unchecks "Several answers are correct" of that question
- **THEN** "red" (the first marked option) stays marked and "blue" is unmarked, the marks are radios, `onChange` is called once with `"multiple": false` and `correct` true only for "red", and focus stays on the checkbox
- **AND** under the checkbox a neutral line with the `info` icon and the muted text "Only the first marked option stays marked." (Russian «Отметка осталась только у первого отмеченного варианта.») is shown, not red and not a banner, and the checkbox is described by it (`aria-describedby`); the line is not a live region; one visually hidden polite status of the Editor says "Question 2: only the first marked option stays marked." («Вопрос 2: отметка осталась только у первого отмеченного варианта.») once
- **AND** the status is reset when the notice goes, so the same notice later is announced again: after the notice, a change of a mark of that question (the notice goes), "Several" switched on, two options marked and "Several" switched off again, the node text of the status differs from what it was just before the switch (it is emptied when the notice goes, or ends with a no-break space on a repeat, as `items/matching/entry.tsx` does), so a screen reader says it a second time
- **AND** with one option marked or none marked nothing is dropped and neither the line nor the status is shown
- **AND** the line stays after a minute of fake time and while the teacher types, and goes when a mark of that question changes (a mark, the checkbox, "Add option", "Remove option") and on Save, "Discard" and another item; it is kept with the question, so "Up" and "Down" carry it along and "Remove question" takes it away
- **AND** no payload with two correct options and `multiple` not true is ever emitted

#### Scenario: web-item-test/R1-S9 A question with no correct option shows a neutral hint and still saves
- **GIVEN** the draft of R1-S14 (one question, nothing marked), and a saved item with a question whose marks are all cleared, UI language `en` and in a second run `ru` (a component test over a stubbed save)
- **WHEN** the editor is shown, then an option is marked, then unmarked again, and then "Save" is pressed with nothing marked
- **THEN** from the first frame, under the question's options Add row, a neutral line with the `info` icon and muted text reads "No option is marked as correct. Students get this question right only by choosing none of the options." (Russian «Верный вариант не отмечен. Ученик ответит на этот вопрос верно, только если не выберет ни один вариант.»), not red, with no live region, and the question's `role="group"` element is described by it (`aria-describedby`; no mark carries the description, so a screen reader says it once on entering the group and not at every mark or arrow press)
- **AND** the line goes when an option is marked and comes back when no option is marked again, in radio mode and in checkbox mode; it is not shown for a question that has a mark
- **AND** "Save" is not blocked: the check finds nothing for it (R2-S1), one request is sent with every `correct` false, and no message and no banner is shown for it

#### Scenario: web-item-test/R1-S10 "Add question" and "Add option" append a block and put focus on its first field
- **GIVEN** the editor of R1-S2 over a saved item with two questions at 1280 CSS px, and in a second run at 360 CSS px with the page scrolled to the end (a component test and a browser test)
- **WHEN** the teacher presses "Add option" of question 1, and then "Add question"
- **THEN** a fourth option is appended last in question 1 with an empty input named "Question 1, option 4" and an unmarked mark, `onChange` is called once with the payload plus `{"text": "", "correct": false}`, the counter reads "Options: 4 of 10", and focus is on the new option's input, not on `<body>`
- **AND** a third question is appended last with the heading "Question 3", an empty text area named "Question 3, text", `multiple` false and two empty unmarked options, the counter reads "Questions: 3 of 25", and focus is on the new question's text area
- **AND** in the second run the new block is scrolled into view and the focused field is not hidden by the sticky footer or the tab bar, and no request is sent in either run

#### Scenario: web-item-test/R1-S11 "Remove option" removes at once, and "Remove question" asks first and puts focus on a named control
- **GIVEN** the editor of R1-S2 over a saved item with the questions A, B and C of four options each, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Remove option: <text of option 2 of B>" (B has three options), then "Remove option" of the last option of B (B has two options and both of its "Remove option" buttons are natively `disabled`), then "Remove question 2" (B) and presses "Keep question", then "Remove question 2" again and presses Escape, then "Remove question 2" again and presses the dialog's close button, then "Remove question 2" again and presses "Remove question" in the dialog, then "Remove question 2" (now C, the last) and confirms it, and then tries to press the "Remove question" button at one question
- **THEN** after the first press focus is on the text input of the option that took the removed option's place ("Question 2, option 2"), after the second (the last option removed) on the input of the option before it ("Question 2, option 2"); the numbers of the remaining options and the counter follow ("Options: 3 of 10", then "Options: 2 of 10"); neither press asks anything (Remove option acts at once, as the "Remove option ×" row action of `design-code.md` and matching's Remove pair do)
- **AND** each press of "Remove question 2" opens the app's confirmation dialog (the pattern of the item Delete dialog): a modal dialog named "Remove question 2?" («Удалить вопрос 2?»), the text "Question 2 and its options are removed from the editor. The item changes when you save." («Вопрос 2 и его варианты удаляются из редактора. Задание изменится, когда вы сохраните.», with a no-break space U+00A0 after «и»; the number in the text is the number of the question, as in the title), its buttons in this order, "Keep question" («Оставить вопрос») first, focused and secondary, then the danger "Remove question" («Удалить вопрос»), and the dialog's own close button; nothing is removed, `onChange` is not called and no request is sent while it is open
- **AND** "Keep question", Escape and the close button close the dialog with the question and its texts unchanged and put focus back on the "Remove question 2" button that opened it (the first, second and third dialogs), and "Remove question" in the dialog removes the question, calls `onChange` once, and moves focus to the text area of the question that took B's place ("Question 2, text", holding C's text), and for the last question removed to the text area of the question before it; the counter reads "Questions: 1 of 25" at the end, and the "Remove question" button at one question is natively `disabled`, so a further press opens nothing, as did the two "Remove option" buttons of B at two options
- **AND** focus is never on `<body>`, and "Remove question" stays a muted word button (the danger look is the dialog's confirm button only)

#### Scenario: web-item-test/R1-S12 "Up" and "Down" move a question and focus follows it
- **GIVEN** the editor of R1-S2 over a saved item with the questions A, B and C in that order, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Down: Question 1", then "Down: Question 2" (the same question, now second), then "Up: Question 3" (the same question, now last), and in a further run on a fresh list presses "Up: Question 3", then "Up: Question 2"
- **THEN** after the first press the questions read B, A, C with `onChange` called once and focus on the moved question's own "Down" (now named "Down: Question 2"); "Up" of the first question and "Down" of the last are natively `disabled` at every moment
- **AND** a move that brings the question to the last position puts focus on its "Up" (after the second press, B, C, A: "Up: Question 3"), a move to the first position on its "Down" (in the further run after the second press, C, A, B: "Down: Question 1"), never on the disabled button and never on `<body>`, as web-content-items R3-S8 and R3-S9 say for items; any other move leaves focus on the same button of the moved question
- **AND** the texts, the marks, the options, the "kept" line of R1-S8 and the messages of R2-S10 move with their question, the headings and names renumber by position, the radios of a moved question keep their group, and no request is sent

#### Scenario: web-item-test/R1-S13 The blocks are rewritten from the payload only when it no longer matches
- **GIVEN** the editor of R1-S2 over a saved item in which the teacher has typed "s" at the end of an option's text with the caret in the middle, and a component test over a stubbed save
- **WHEN** the teacher types another character, then a Save succeeds with the answer's payload equal to what was sent, then in a second run presses "Discard" and confirms "Discard changes", and in a third run the draft is reset by "Load saved version" (web-content-items R8-S17)
- **THEN** while typing and after the Save the texts, the caret and the focus stay as typed in the same input (the questions and options keep their own identity), and a payload that lacks `multiple` on a question counts as `multiple` false when it is compared with the rows
- **AND** after "Discard changes" or "Load saved version" the questions show the saved payload, and the messages, the "kept" line and the marks of an earlier Save are gone

#### Scenario: web-item-test/R1-S14 A pick of "Multiple choice" opens the draft and the first Save creates the item, against the real backend
- **GIVEN** the real backend, a teacher with a course whose target language is `en`, a lesson with a part holding no item, and the picker open, at 1280 CSS px (`desktop-chromium`) and in a second and a third run at 360 CSS px (`phone-chrome` and `phone-safari`)
- **WHEN** the teacher activates the entry "Multiple choice", types "Which word is a verb?" into the question, `run ` (a trailing space) and `table` into the two options, marks the first option, and presses "Save" once
- **THEN** after the pick no request of any kind has been sent, the editor shows one question with two empty options, the counters "Questions: 1 of 25" and "Options: 2 of 10", the no-correct line of R1-S9, "Remove question" and both "Remove option" buttons disabled, and the muted preview line "Appears here after you save the item." stands in place of the box (web-content-items R15-S1, R15-S2)
- **AND** at 1280 CSS px the part holds one row "Test, Not saved yet" with `?item=new`; at 360 CSS px no draft row is shown, since the outline is not shown (R15-S3), and `?item=new` is in the address
- **AND** after "Save" exactly one `POST` is sent with the body `{"type": "test", "payload": {"questions": [{"text": "Which word is a verb?", "multiple": false, "options": [{"text": "run ", "correct": true}, {"text": "table", "correct": false}]}], "unchecked": false}}` and no `title` key (R16-S1), the trailing space of "run " kept
- **AND** the answer 201 gives the new id in the address, the note "Saved", the preview box with the View, and focus on the editor heading (R16-S2); at 1280 CSS px the part holds exactly one row "Test, Which word is a verb?" with the new id, and at 360 CSS px the editor view stays (R16-S3), and after the title bar's back button the outline shows that one row

#### Scenario: web-item-test/R1-S15 Discarding an edited test draft sends nothing, against the real backend
- **GIVEN** the draft of R1-S14 open and edited with text in the question, at 1280 CSS px and in two runs at 360 CSS px
- **WHEN** the teacher presses "Discard", and then "Discard changes"
- **THEN** "Discard changes?" is asked first (web-content-items R17-S2), and after "Discard changes" focus is on the part's "Add item" and the part holds no item: at 1280 CSS px the draft row is gone, at 360 CSS px the outline is shown (R17-S7) with no draft row
- **AND** no `POST` and no other request of the item was sent during the run

### Requirement: R2 Errors: the check before Save and the backend 400 at the question's or option's input

The Editor's check (web-content-items R7-S15) SHALL stop Save before any request on no question, fewer than 2 options, a blank text, a repeated option text and several correct options with `multiple` not true, all reported at once. One mapper turns the check's errors and a backend 400 at `payload.questions` paths into one message under the input of its question or option, or under that list's Add row, kept with its question or option. The lengths and counts are the backend's.

#### Scenario: web-item-test/R2-S1 Blank texts stop the Save, with a message under each blank input
- **GIVEN** the untouched draft of R1-S14 (one blank question, two blank options), UI language `en`, in a second run the first Save of a draft with the question text `   ` (spaces) and option 1 `x`, option 2 a single tab character, in a third run a saved item with unsaved changes whose option 2 of question 1 is blank, in a fourth run the first draft with the UI language `ru`, and in a fifth run the first Save of a draft with option 1 `U+001F` (the unit separator alone, a whitespace character of `Character.isWhitespace`) and a filled question and option 2 (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH`, no `POST`), and the check returns in the first run `payload.questions[0].text`, `payload.questions[0].options[0].text` and `payload.questions[0].options[1].text`, each `["REQUIRED"]`; in the second run the text and option 2; in the third run option 2 only; in the fifth run option 1 only
- **AND** each such input is marked `aria-invalid="true"` with the danger border, described by its own message under it with the alert icon and no `role="alert"`: "Enter the question." under a question's text area and "Enter the option." under an option's input (Russian «Введите вопрос.» and «Введите вариант.»), and only that input carries a message
- **AND** focus is on the first marked input in document order (the text area of question 1 in the first run), no footer banner is shown since as many inputs are marked as there are payload keys, the typed texts stay, "Save" is enabled with its idle label and the note keeps its text ("Unsaved changes", for a draft "Not saved yet")
- **AND** Enter pressed in an option's input submits the editor form as it does in the Title field (web-content-items R7-S12): the same check runs and the same messages show, and no request is sent; Enter in a question's text area is a line break and submits nothing

#### Scenario: web-item-test/R2-S2 A repeated option text is marked at every later option of its question, and a value with its own error is not compared
- **GIVEN** a test item with unsaved changes, UI language `en` and in further runs `ru`, and one run for each of the option lists of one question (an option written by its text): (a) `[a, b, a]`; (b) `[a, a, a]`; (c) `[a, "", a]`; (d) `["", "", b]`; (e) two questions with the same options `[x, y]` and `[x, y]`; (f) two options of 101 letters "a" (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent in (a) to (d) and the check returns `payload.questions[0].options[2].text` `["INVALID_FORMAT"]` for (a), `options[1].text` and `options[2].text` for (b), `options[1].text` `["REQUIRED"]` and `options[2].text` `["INVALID_FORMAT"]` for (c), `options[0].text` and `options[1].text` each `["REQUIRED"]` and no `INVALID_FORMAT` for (d)
- **AND** in (e) the check finds nothing, the same text in two questions being allowed, and in (f) the check finds nothing (an over-long text counts as one with an own error for this rule only, so the client never reports a repeat where the backend says `TOO_LONG`), and one request is sent
- **AND** the message is "This option repeats an earlier one in this question. Each option must differ." (Russian «Этот вариант уже есть выше в этом вопросе. Варианты не должны повторяться.»), under each later option of the repeat only, never under the earliest, and each question is compared on its own

#### Scenario: web-item-test/R2-S3 Only an exact repeat is a repeat, and a no-break space, a figure space and a byte-order mark are not blank
- **GIVEN** a test item with unsaved changes, UI language `en`, and one run for each of the option lists of one question: (a) `[Go, go, " go", "go "]`; (b) `[ёлка, елка, Ёлка]`; (c) the "e" followed by U+0301 and the composed "é" (U+00E9); (d) `[U+00A0, a]`; (e) `[U+2007, U+FEFF, U+202F]` (a figure space, a byte-order mark and a narrow no-break space, each alone as an option); and in a further run a question whose text equals one of its options (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in every run the check finds nothing, since the comparison is exact and made on the text as typed (no trim, no case fold, no normalisation, "ё" and "е" different), the blank test is that of `String.isBlank` (every character is whitespace as `Character.isWhitespace` reads it: U+001F is, while U+00A0, U+2007, U+202F and U+FEFF are not, so each of those alone is not blank in (d) and (e)), and a question's text may equal its option
- **AND** one `PATCH` is sent with the texts exactly as typed, the answer 200 gives the note "Saved", and no message is shown

#### Scenario: web-item-test/R2-S4 No question or fewer than two options stop the Save with a message under the Add row and the banner
- **GIVEN** a test item whose stored payload (a stubbed `GET`, a state the editor's own buttons never produce) is `{"questions": []}`, in a second run a question with one option `{"text": "a", "correct": false}`, in a third run a question with `"options": []`, UI language `en`, and in a fourth run the second with `ru`, with an unsaved change made in the Title field (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, and the check returns the one key `payload.questions` `["REQUIRED"]` in the first run (the question rules then have nothing to check), `payload.questions[0].options` `["TOO_SHORT"]` in the second and `["REQUIRED"]` in the third
- **AND** the first run shows "Add at least 1 question." (Russian «Добавьте не меньше 1 вопроса.») under the "Add question" row, and the second and third show "Add at least 2 options." (Russian «Добавьте не меньше 2 вариантов.») under that question's options Add row, each with the alert icon and no `role="alert"`
- **AND** no input is marked by those keys, so the footer banner "Some of the entered values are not valid." with `role="alert"` is shown (web-content-items R7-S13), with focus on "Save" when no input is marked at all; "Add question" and "Add option" stay usable, so the teacher adds one and presses "Save" again: the messages and the banner are gone before the check runs again (R2-S10)

#### Scenario: web-item-test/R2-S5 Everything the check finds is shown at once, on both levels
- **GIVEN** a test item with unsaved changes and the questions: question 1 with a blank text and one option; question 2 with a text, options `[a, a, ""]`; question 3 with a text, options `[x, y]` and two marks with `multiple` not true (a stored state); UI language `en`, in a second run `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, and the check returns in one pass `payload.questions[0].text` `["REQUIRED"]`, `payload.questions[0].options` `["TOO_SHORT"]`, `payload.questions[1].options[1].text` `["INVALID_FORMAT"]`, `payload.questions[1].options[2].text` `["REQUIRED"]` and `payload.questions[2].options` `["INVALID_FORMAT"]`, where the backend would answer in two stages (item-test R2-S11a), and a repeat does not hide the several-correct error
- **AND** every message stands under its own input or Add row at the same time, the text area of question 1 and the inputs of question 2 are marked, focus is on the first marked input (the text area of question 1), and the footer banner is shown because the two list-level keys have no input to mark (R2-S4, R2-S6)

#### Scenario: web-item-test/R2-S6 Several correct options with `multiple` not true are shown as checkboxes and refused, never unmarked silently
- **GIVEN** a test item whose stored payload (a stubbed `GET`, a state the backend refuses at storage: item-test R2-S14) has one question with `multiple` absent and two options marked, UI language `en` and in a second run `ru`, with an unsaved change made in the Title field (a component test)
- **WHEN** the editor is shown, then "Save" is pressed, then "Several answers are correct" is checked and "Save" is pressed again; and in a further run on a fresh copy of the item, with no Save before, one of the two marks is unchecked
- **THEN** the question shows checkboxes (R1-S6: two marks stand) with "Several answers are correct" unchecked and both marks kept and no "Clear correct option" button (what is stored is what is shown; nothing is dropped and no "kept" line is shown)
- **AND** the first "Save" sends no request and the check returns `payload.questions[0].options` `["INVALID_FORMAT"]`, shown under that question's options Add row as "Mark one correct option, or turn on “Several answers are correct”." (Russian «Отметьте один верный вариант или включите «Верно несколько ответов».»), with the footer banner since no input is marked
- **AND** after the checkbox is checked the next "Save" sends one `PATCH` with `"multiple": true` and the two marks, and the message and the banner are gone
- **AND** in the further run, once one mark is unchecked only one mark stands, so the marks of the question become radios in place (the same rows and inputs, the typed texts kept, focus staying on the control that was pressed), "Several answers are correct" stays unchecked, "Clear correct option" is shown and enabled, `onChange` is called once with `"multiple": false` and one `correct` true, no "kept" line is shown, and the next "Save" sends one `PATCH` with those values

#### Scenario: web-item-test/R2-S7 A backend 400 is mapped to the question's or option's input and a message
- **GIVEN** a test item with two questions of three options each and unsaved changes, a component test with the `PATCH` answered by a stubbed 400 `VALIDATION_FAILED` with one error in turn (a state the client's own check never lets through, except where scenario R2-S9 says it comes from the real backend), UI language `en`, and each again in `ru`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered with one error of those named below, one run for each
- **THEN** `payload.questions[1].text` `REQUIRED` shows "Enter the question." under the text area of question 2, `payload.questions[1].text` `TOO_LONG` shows "The question is longer than 500 characters. Shorten it." (Russian «Вопрос длиннее 500 символов. Сократите его.»), `payload.questions[0].options[2].text` `REQUIRED` shows "Enter the option." under that option's input, `.text` `TOO_LONG` shows "The option is longer than 100 characters. Shorten it." (Russian «Вариант длиннее 100 символов. Сократите его.»), and `.text` `INVALID_FORMAT` shows the repeat message of R2-S2
- **AND** `payload.questions[0].options` `REQUIRED` and `TOO_SHORT` show "Add at least 2 options." and `TOO_LONG` shows "Use at most 10 options." (Russian «Допускается не больше 10 вариантов.») under that question's options Add row, `payload.questions[0].options` `INVALID_FORMAT` shows the several-correct message of R2-S6 there, and `payload.questions` `REQUIRED` and `TOO_SHORT` show "Add at least 1 question." and `TOO_LONG` "Use at most 25 questions." (Russian «Допускается не больше 25 вопросов.») under the "Add question" row; a list-level message marks no input, so the footer banner is added as R2-S4 says
- **AND** `payload.questions[1]` `REQUIRED` (a null question) and `INVALID_TYPE`, and `payload.questions[1].multiple` `INVALID_TYPE`, show the generic message `fieldErrors.<code>` (the text of the bundle key, read through the key and not hard-coded; today "Fill this in." and "This value is not valid. Check it." as an example only) under the text area of question 2; `payload.questions[0].options[1]` `REQUIRED`, `.options[1].correct` `REQUIRED` and `INVALID_TYPE`, and `.options[1].text` `INVALID_TYPE` show it under that option's input; `payload.questions[0].options` `INVALID_TYPE` shows it under that question's options Add row and `payload.questions` `INVALID_TYPE` under the "Add question" row; a code with no message of its own at a known path always falls back to `fieldErrors.<code>`
- **AND** in every run the typed texts stay, the question and option of the key are found from the payload the Editor snapshotted when the check ran at the Save press, and the input of the message is marked and, when it is the first marked one, focused

#### Scenario: web-item-test/R2-S8 The check and a 400 read the same
- **GIVEN** the Editor of R1-S2 over a question with the options `[a, a]` and unsaved changes, UI language `en` (a component test)
- **WHEN** the teacher presses "Save" and the check returns `payload.questions[0].options[1].text` `["INVALID_FORMAT"]`, and in a second run the Editor is given the same `errors` object through its prop as a stubbed 400 would deliver it
- **THEN** both runs show the one message "This option repeats an earlier one in this question. Each option must differ." under the input of option 2: the mapper reads only the `errors` prop and the snapshot, so the same keys and codes give the same messages
- **AND** a code with no message of its own at a path (for example `INVALID_TYPE` at `payload.questions[0].options[1].text`) falls back to `fieldErrors.<code>` (asserted through the key) under that input

#### Scenario: web-item-test/R2-S9 A limit the client does not check comes back from the real backend
- **GIVEN** the real backend, the draft of R1-S14 open, UI language `en`, one run for each of four fillings: question text of 501 letters "a" with two valid options; one option of 101 letters "a"; two equal options of 101 letters "a"; one option of 101 letters "я" (Cyrillic); each run on `desktop-chromium` (1280 CSS px), `phone-chrome` and `phone-safari` (360 CSS px)
- **WHEN** the teacher presses "Save"
- **THEN** the check finds no error (the client shows no length message, an over-long option is compared for no repeat, and the fields have no `maxlength`, so all 501 or 101 letters are in the field) and one `POST` is sent, and the answer 400 `VALIDATION_FAILED` gives `payload.questions[0].text` `TOO_LONG` in the first run, `payload.questions[0].options[0].text` `TOO_LONG` in the second, `options[0].text` and `options[1].text` `TOO_LONG` and no `INVALID_FORMAT` in the third, and `options[0].text` `TOO_LONG` in the fourth
- **AND** the message "The question is longer than 500 characters. Shorten it." (or the option one) shows under the field of its question or option, which is marked and focused, the typed text stays, and no footer banner is shown
- **AND** at 360 CSS px the page has no horizontal scroll, the message wraps inside its block, and the focused field is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-test/R2-S10 A message goes with its question or option, stays while the teacher types and is gone at the next Save
- **GIVEN** a test item with the questions A (text blank; options "a" and "b") and B (a text; options "c", blank and "d") and unsaved changes, and the Save pressed once (the check returns `payload.questions[0].text` and `payload.questions[1].options[1].text`, each `["REQUIRED"]`)
- **WHEN** the teacher presses "Down: Question 1", then types "x" into the marked option input, then presses "Remove option" of the option "c", then presses "Add option" of that question, and then presses "Save" again
- **THEN** after "Down: Question 1" the message "Enter the question." stands under the text area of A, now the second question, and "Enter the option." under the blank option of B, now the first question: each message and each mark moved with its question or option (the Editor keeps a stable local id for each question and option and maps the paths to them when the errors arrive), and the numbers in the names follow the position
- **AND** typing keeps the message and the mark (the list is built once when the errors arrive, from the snapshot of the Save press, and is not a live check); the removal of an option takes that option's message with it when it had one and leaves the others under their own inputs; the added option has none; "Remove question" takes the question's messages with it
- **AND** when the next Save starts the Editor receives `errors` `{}`, so every message and mark is gone before the check runs, and comes back only if the check or the backend finds an error again; an input with no message shown has no `aria-invalid`, and no message has `role="alert"` or is a live region

#### Scenario: web-item-test/R2-S11 An error the Editor cannot place falls back to the banner
- **GIVEN** an item with unsaved changes and two valid questions, and the `PATCH` answered (a stubbed response) 400 `VALIDATION_FAILED` with `[{"field": "payload.questions[9].text", "code": "REQUIRED"}]` in the first run (a question index the sent payload does not have), with `[{"field": "payload.questions[0].extra", "code": "UNKNOWN_FIELD"}]` in the second, with `[{"field": "payload", "code": "INVALID_FORMAT"}]` (a NUL or a lone surrogate) in the third, and with `[{"field": "payload.questions[0].options[0].text", "code": "REQUIRED"}, {"field": "payload.questions[0].options[0]", "code": "REQUIRED"}]` (two keys for one input) in the fourth, and with `[{"field": "payload.unchecked", "code": "INVALID_TYPE"}]` in the fifth (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first three runs and the fifth the Editor shows no message for the key, no input is marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as web-content-items R7-S13 says
- **AND** in the fourth run one input is marked for two keys and the banner is added beside its message (web-content-items R7-S14: fewer marked inputs than keys), focus on that input, the redundancy accepted as for the matching editor

#### Scenario: web-item-test/R2-S12 Twenty-five blank questions keep the footer reachable
- **GIVEN** a test draft brought to 25 questions by "Add question", at 1280 CSS px and at 360 CSS px, against the real backend (the check stops the Save, so no request is made), UI language `en`
- **WHEN** the teacher presses "Save"
- **THEN** 75 messages stand under the 75 inputs (25 "Enter the question." and 50 "Enter the option."), no banner is shown (75 keys, 75 marked inputs), focus is on the text area of question 1, and no request is sent
- **AND** the page has no horizontal scroll at 360 CSS px, and "Save" stays reachable: the sticky footer keeps its place and the focused field is not hidden under it or under the tab bar (WCAG 2.4.11)

#### Scenario: web-item-test/R2-S13 A 400 that arrives after a question was moved or removed during the Save is mapped by the ids of the Save press
- **GIVEN** a test item with the questions A, B and C (valid, three options each) and unsaved changes, UI language `en`, a component test whose `PATCH` is held until released (a stubbed answer)
- **WHEN** the teacher presses "Save" (the check passes and the `PATCH` is sent, held), then while it is in flight presses "Remove question 2" (B) and confirms "Remove question" in its dialog, and then presses "Down: Question 1" (the questions now read C, A), and then the `PATCH` is answered 400 `VALIDATION_FAILED` with `payload.questions[0].options[1].text` `REQUIRED` and `payload.questions[1].text` `REQUIRED`
- **THEN** the message "Enter the option." stands under option 2 of A, which now is the second question: the key `payload.questions[0].options[1].text` is read against the snapshot of the Save press (A, B, C by their ids) and finds A's option by the ids, so the moved question keeps its message; that input is marked and focused
- **AND** the key `payload.questions[1].text` belongs to B, which the teacher removed in flight: its message goes with the question and nothing is shown for it, so one input is marked for two keys and the footer banner "Some of the entered values are not valid." is shown beside the message (the count rule of web-content-items R7-S14)
- **AND** the typed texts and the moved and removed questions stay as the teacher left them, "Add question", "Remove question", "Up" and "Down" stay enabled while the `PATCH` is in flight, and no second request is sent

### Requirement: R3 The interactive view: a fieldset of native radios or checkboxes per question

The `View` of `test` SHALL show the student's shape `{questions}` as one fieldset per question, its legend the question text, a hint "Choose one." or "Choose all that apply." and full-width option rows with a native radio, or a checkbox when `multiple` is true, in the stored order. Without `onAnswer` it keeps its own picks (by identity in the editor preview, else by index), with no request and no result; with it, it is controlled (R5). `project` leaves out blank parts and never shuffles.

#### Scenario: web-item-test/R3-S1 The view shows a fieldset per question with the legend, the hint and the option rows
- **GIVEN** a test content `{"questions": [{"text": "Which word is a verb?", "multiple": false, "options": [{"text": "run"}, {"text": "table"}, {"text": "blue"}]}, {"text": "Pick the colours", "multiple": true, "options": [{"text": "red"}, {"text": "dog"}, {"text": "blue"}]}, {"text": "Say hello", "options": [{"text": "hi"}, {"text": "bye"}]}]}` (a component test of the `View`), UI language `en`, content language `en`; in a second run the UI language `ru` with the content `{"questions": [{"text": "Выберите глагол", "multiple": false, "options": [{"text": "бежать"}, {"text": "стол"}]}]}`; and in a third run the texts `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` as a question and options, and a question text of two lines
- **WHEN** the `View` is shown with no `answer`, `onAnswer`, `disabled` or `errors` prop
- **THEN** three fieldsets stand in the stored order, each with a `<legend>` that holds the question text (in the content language as `lang`, line breaks kept by `white-space: pre-wrap`, wrapping anywhere), and no question number
- **AND** between the legend and the options a muted `--text-small` line, not a live region, carries the UI language as `lang` and reads "Choose one." for the questions 1 and 3 (the third has no `multiple`, which counts as false) and "Choose all that apply." for the question 2 (Russian «Выберите один вариант.» and «Выберите все подходящие варианты.»), and the fieldset is described by it (`aria-describedby`)
- **AND** the options are a list of `<label>` rows, each holding a native `<input type="radio">` (questions 1 and 3) or `<input type="checkbox">` (question 2), unchecked, and the option text in the content language, with no key handler of the page
- **AND** in the third run each text is shown literally: the text nodes hold the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`, and the markup has no `b`, `strong`, `a` or formula element made from them
- **AND** the DOM holds no `correct` flag and no `data-*` attribute that tells a right option, and no hidden live region

#### Scenario: web-item-test/R3-S2 A radio question takes one pick, a checkbox question any number
- **GIVEN** the `View` of R3-S1, UI language `en` (a component test)
- **WHEN** the teacher presses the row "table", then the row "run" of question 1 (pressing the text of the row, not the input), and in question 2 presses "red", "blue" and then "red" again
- **THEN** after "table" its radio is checked and the row shows the checked look, after "run" only "run" is checked ("table" is not), and the other questions are unchanged
- **AND** in question 2 "red" and "blue" are both checked after the second press, and after the third only "blue" remains
- **AND** no request is sent, no result, mark or check button is shown, the note and the draft do not change, and a press on a row's text changes its native input once (the row is one hit target)

#### Scenario: web-item-test/R3-S3 Radio groups never merge, in one View or between Views on a page
- **GIVEN** two items of the type `test` on one page (the lesson preview page), each with two radio questions, and the radio `name`s read from the DOM (a component test)
- **WHEN** the teacher picks "run" in question 1 of the first item, then "walk" in question 1 of the second, then "table" in question 2 of the first
- **THEN** each of the four radio groups has its own `name` (one `useId()` of its View instance plus a key of its question, which for this content, with no editor identity, is the question index), every pick stays checked in its own group, and no pick unchecks another group's radio
- **AND** the names carry no hint of a right answer, and a re-render does not change them

#### Scenario: web-item-test/R3-S4 `project` gives the student's shape in the stored order and leaves out what students cannot use
- **GIVEN** the `test` entry (a unit test) and the payload of the questions 1 and 2 of R1-S2 with `correct` flags, and the payloads: a question with a blank (whitespace-only) text between two good ones; a question whose option 2 is blank; a question whose options are `[a, b, a, c]`; a question with `multiple` absent; a question with every option blank; `null`; `{"questions": "x"}`; questions holding a `null`, a question with a non-string text and an option that is `null` or has a non-string text
- **WHEN** `project` is called with each, twice with the first
- **THEN** the first result is an object with the key `questions` only: an array of `{"text", "multiple", "options": [{"text"}]}` in the stored order of the questions and of the options, `multiple` a boolean (false when absent), with no `correct` anywhere in its JSON, the same in both calls, and the options never shuffled or rotated
- **AND** a question with a blank or non-string text, a `null` question, and a question left with no option are left out; in a question a blank or non-string option, a `null` option and an option that repeats an earlier one (exact text) are left out; a question left with one option stays
- **AND** `null`, a non-array `questions` and a payload with nothing left give `{"questions": []}` without throwing

#### Scenario: web-item-test/R3-S5 The look of an option row: idle, hover, checked and focused
- **GIVEN** the `View` of R3-S1 in the preview at 1280 CSS px, with one radio checked, one checkbox checked and the others idle (a browser test with computed styles)
- **WHEN** the rows are measured, one is hovered with a pointer and one input is focused with the keyboard
- **THEN** an idle row has the `--color-surface` fill, a `--border-width` `--color-control-border` border, the radius `--radius`, `--text-reading`, the text colour `--color-text`, a minimum height of `--control-height`, `--space-group` padding, `touch-action: manipulation`, and a native input inset like text and `--space-inline` from the text, with `accent-color` `--color-accent`
- **AND** a row whose input is checked (`:has(input:checked)`) has the `--color-accent-subtle` fill and a `--border-width-strong` `--color-accent` border with the padding reduced by one border width (the text does not move), and no 3px bar; the native mark shows the state too, so colour is never the only cue
- **AND** under a pointer the border of an idle row is `--color-text-muted` (only under `@media (hover: hover)`), and a hovered row whose input is checked keeps its `--color-accent` `--border-width-strong` edge and the text does not move (the hover rule is `:not(:has(input:checked))`, as matching's selected row), the keyboard focus ring on the input (2px with the offset of 2px) is complete, lies inside its row and never touches the row's edge or a neighbouring row, since rows are `--space-inline` apart, and the changes of fill and border colour are not animated under `prefers-reduced-motion`

#### Scenario: web-item-test/R3-S6 The rows are full width and wrap long text at every width
- **GIVEN** a test item of one question of 500 characters with line breaks and six options, one of 100 letters with no space, in the preview at 360 CSS px, at 1280 CSS px in the single-column editor, at 1600 CSS px on `desktop-chromium` only in the two-column editor with the tree shown (its preview column is about 396 CSS px wide), and on the lesson preview page at 1280 CSS px (a browser test)
- **WHEN** the `View` is shown
- **THEN** in every run the options are one column of full-width rows (no container query, no side-by-side layout), each at least `--control-height` high and the whole row a target at least that tall, the rows `--space-inline` apart
- **AND** the legend and every option text wrap anywhere and are never clamped, the 100-letter word wraps inside its row, in a row whose text wraps to several lines the native box is centred on the first text line (its vertical centre within 1 CSS px of the centre of that line), not on the middle of the row, the lists and the page have no horizontal scroll (at 360 CSS px too, web-client R7), and a focused row is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-test/R3-S7 Keyboard order and native keys
- **GIVEN** the item of R3-S1 in the editor at 1280 CSS px, and in a second run at 360 CSS px, in `en` and in `ru` (a browser test)
- **WHEN** the teacher tabs from the Title field through the editor to the View, then presses ArrowDown and Space inside a radio group, and Space on a checkbox
- **THEN** after the editor's controls ("Add question", "Save", "Discard" when enabled) the Tab goes through the View's fieldsets in order, a radio group being one stop (the checked radio, or the first when none is checked) and each checkbox one stop of its own
- **AND** ArrowDown moves the checked radio to the next option and changes it once, Space toggles a checkbox, Enter and Escape do nothing of the page's (no dialog, no request, no submit, since the preview is outside the editor form), and the keys are the native input's own, with no key handler of the page

#### Scenario: web-item-test/R3-S8 Picks are local, kept by index for a View shown alone, and the controlled props are ignored
- **GIVEN** the `View` of R3-S1 with "run" picked in question 1 and "red" and "blue" checked in question 2, then rendered again with the content where the text of "run" is changed to "runs", then with the option "blue" of question 2 removed (a checked one), then with an option "blue" added again as the last option of question 2 (at the index of the removed one), then with `answer`, `onAnswer`, `disabled` and `errors` props given (a component test of the `View` alone, its content not tied to an editor)
- **WHEN** the content changes as said, and a row is pressed in the last run
- **THEN** after the retyped text the pick stays on the same option index, since content with no editor identity keeps picks by index (the editor preview keeps them by identity, R4-S1) (the option now reads "runs" and is checked), after the removal the pick for "blue", an option that no longer exists, is dropped, the other picks ("run" and "red") stay and "blue" is gone, and the option added again at that index is shown unchecked, since the dropped pick does not come back
- **AND** in the last run, with `onAnswer` given, the `View` is controlled (R5): a press calls `onAnswer` with the new picks and the picks shown are `answer`, `disabled` disables the rows and `errors` marks the questions; the local state this scenario describes is the mode without `onAnswer`, which the preview and the lesson preview page use

### Requirement: R4 The preview, the lesson preview, the student page and the outline row

The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, and the picks are lost on Discard, on "Load saved version" and on another item. In the box a pick SHALL stay with its question and option through edits and moves made in this editor, not with its position. A student sees the `View` in the answer form of the frame, with "Send" and the result (R5, R6). `outlineText` SHALL return the first line of the first question's text.

#### Scenario: web-item-test/R4-S1 The preview follows the typed questions and keeps each pick on its question and option
- **GIVEN** a selected test item with the questions of R1-S2, in the editor at 80rem and wider (a component test, the preview delay passed), with "run" picked in question 1 and "red" and "blue" checked in question 2 in the preview
- **WHEN** the teacher types "s" at the end of the text of the option "run", and in further runs changes the text of question 1, adds a question and fills it, presses "Down: Question 1" and then "Up: Question 2", removes the option "blue" of question 2 and then adds an option and types "blue" in it again, and clears the text of question 2
- **THEN** after the preview delay the preview shows the current questions; in the first run the pick stays on the same option and the option reads "runs"
- **AND** in the second and third runs the picks stay and the new question appears unpicked; in the fourth run each pick is on its own question after each move (after "Down" the colours question stands first with "red" and "blue" checked and the verb question second with "run" checked, after "Up" they are back), and the radios of the moved question keep their `name`; in the fifth run the pick for the removed option "blue" is dropped, the others stay, and the option typed again is shown unchecked; in the sixth run the question with a blank text is left out of the preview and the others stay
- **AND** the options are shown in the stored order in every run, never shuffled

#### Scenario: web-item-test/R4-S2 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected test item whose questions have every text cleared by the teacher, in a second run one complete question and one question whose options are all blank, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box, the second shows the one complete question only, and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a pick made, the picks are cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another test item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-test/R4-S3 `outlineText` gives the first line of the first question and never throws
- **GIVEN** the `test` entry (a unit test), and the payloads: the questions "Which word is a verb?" and "Pick the colours"; a first question with a blank text and a second with "Pick"; a first question whose text is "line one", a newline and "line two"; a first question whose text is a newline, a newline and "late line"; `{"questions": []}`; `null`; `{"questions": "x"}`; `{"questions": [null, {"text": "go", "options": []}]}`; `{"questions": [{"text": 5, "options": []}]}`
- **WHEN** `outlineText` is called with each
- **THEN** the results are "Which word is a verb?", "" (the first question is blank, so nothing, with no look at the later ones), "line one", "late line" (the first non-blank line), "", "", "", "go" (a `null` question is skipped) and "" (a non-string text counts as blank)
- **AND** the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-item-test/R4-S4 The row shows the icon, the short name and the question, wrapped, and the picker the new group
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a test item whose first question is "Which of these words is a verb that describes an action done by a person every day in the morning?", at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the first question «Какое из этих слов является глаголом, который описывает действие человека каждое утро?»
- **WHEN** the teacher opens the lesson page, and chooses the test row
- **THEN** the row has the muted icon `tTest` and the short name "Test" (Russian «Тест») in the type column, which fits `--type-label-width` without breaking the word, and the whole question text wrapped on as many lines as it needs, never clamped
- **AND** the accessible name of the row is "Test, " followed by the whole text of the row, the selected row is marked as the other rows are, the editor heading of the item is "Multiple choice" («Тест с вариантами»), and the page has no horizontal scroll at 360 CSS px
- **AND** the picker shows the group "Questions" («Вопросы») with the entry "Multiple choice" between the groups "Gaps" and "Order and match" (web-content-items R2-S2)

#### Scenario: web-item-test/R4-S5 The lesson preview page shows the questions and sends nothing
- **GIVEN** a lesson with a test item of two questions (one radio, one checkbox), a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher picks an option in each question and changes the pick
- **THEN** the item shows its title when it has one, each question as a fieldset with its legend, hint and full-width option rows in the reading column, in the stored order, with the picks as checked radios and checkboxes
- **AND** no request is sent for the picks, nothing is announced by the View itself, there is no form and no button of the item besides the native inputs, and the DOM holds no `correct` flag and no `data-*` attribute that tells a right option

#### Scenario: web-item-test/R4-S6 Until #533 a student sees the live questions and no Send button
- **GIVEN** the application's registry and a student's lesson page holding a test item (its `content` the student's shape `{"questions": [...]}` as the backend gives it, with `multiple` absent in one question and the options in their stored order), a theory item and an item of an unregistered type, in a component test over a stubbed lesson, in `en` and in `ru`
- **WHEN** the page is shown and the student picks an option
- **THEN** the test item shows its fieldsets with the options in exactly the order received (the `View` never shuffles them), one form in the document holding the fieldsets and exactly one "Send" button, since its entry has an `AnswerResult` (web-student-content R3-S3), the pick is shown as a checked input, and no request is sent for the pick alone
- **AND** pressing "Send" sends the picks (R5-S3); the preview boxes and the lesson preview page stay local and without "Send" (R4-S5); the unregistered item keeps its muted line and the theory item is shown as usual

#### Scenario: web-item-test/R4-S7 A pick leaves the preview only with its question or option, and does not come back
- **GIVEN** a selected test item whose first question has a blank text and two filled options, followed by the two questions of R1-S2, in the editor at 80rem and wider (a component test, the preview delay passed after each step), so that the preview shows the two questions of R1-S2, with "run" picked in the first of them and "red" and "blue" checked in the second; each run starts from this state
- **WHEN** the teacher, in one run, types a text into the blank question; in a second run removes the question that holds "run" and confirms; in a third removes the option "dog", which stands before "blue"; in a fourth clears the text of the option "run" and then types "run" into it again; in a fifth picks "table" instead of "run", changes the text "table" to "run" (a repeat of the first option) and then back to "table"; in a sixth clears the text of the colours question and then types it again; and in a seventh picks "table" instead of "run", changes the text "run" (an earlier option, not picked) to "table" and then back to "run", and then picks "run" and changes its text to "table" and back again
- **THEN** in the first run the question joins before the others and is shown with nothing checked, and "run", "red" and "blue" stay checked in their own questions
- **AND** in the second run the colours question keeps "red" and "blue" and nothing else is checked, and in the third "red" and "blue" stay checked
- **AND** in the fourth, fifth and sixth runs the pick of what left the preview (the cleared option, the repeated option, the question with no text) is dropped: what is typed again is shown unchecked, and the other picks stay
- **AND** in the seventh run an earlier option retyped to equal a later one keeps its own pick or stays unpicked, and the later one's pick is dropped, not passed on: after the first change the one "table" shown is unchecked, and after the text is "run" again neither "run" nor "table" is checked; after "run" is picked, the one "table" shown after its retype is checked, and "run" typed back is still checked; "red" and "blue" stay checked throughout

#### Scenario: web-item-test/R4-S8 The picks stay over a Save, and follow their questions again after Discard
- **GIVEN** a selected test item with the questions of R1-S2 in the editor at 80rem and wider, and a component test over a stubbed save that answers 200 (201 for the first Save of a draft) with a new payload equal to what was sent, the preview delay passed after each step
- **WHEN** the teacher picks "run", checks "red" and "blue", types "s" at the end of the text of question 1 and presses "Save"; in a second run, on a new draft, types "Which word is a verb?" into the question and "run" and "table" into its two options, marks "run" correct, presses the first "Save", answered 201, then picks "run" in the preview that now appears and types into the text of its question; and in a third run, on the saved item, presses "Down: Question 1", confirms "Discard changes", picks "run" and types into the text of its question
- **THEN** in the first run "run", "red" and "blue" are still checked once the preview delay has passed after the answer
- **AND** in the second and third runs "run" stays checked in its question after the typing
- **AND** the sent payload holds for each question only `text`, `multiple` and `options`, and for each option only `text` and `correct`, with no id of the editor, and the `View`'s markup in the preview holds no `data-*` attribute

### Requirement: R5 The student sends a test answer

The `View` of `test` SHALL be controlled by `answer`, `onAnswer`, `disabled` and `errors` over `number[][]`, the option indexes picked in each question (`[]` for none). It reports the fitted array on mount, the entry sends it as `{answer: value}` with no `check`, a question is a `<fieldset disabled>` while busy or held, a single-choice question has a "Clear choice" button, and a 400 at `answer[i]` marks that question's fieldset with a message. An unchecked item's button reads "Send" (R7).

#### Scenario: web-item-test/R5-S1 The controlled View shows the answer by option index and reports the fitted array
- **GIVEN** the `View` of a test content of three questions (a radio question of 3 options, a checkbox question of 3 options, a radio question of 2 options) with `onAnswer` given (a component test), UI language `en`, and in a second run `ru`
- **WHEN** it is shown with `answer` `undefined`, then with `[[1], [0, 2], []]`, then with `[[5], [0, 0, 7, 2], [0, 1]]`, then, on a fresh mount, with a content of two questions and an answer of that length that fits it, and then rendered again with a content of four questions
- **THEN** with `undefined` nothing is checked and `onAnswer` is called once, on mount, with `[[], [], []]`; with `[[1], [0, 2], []]` the option 2 of question 1 and the options 1 and 3 of question 2 are checked and `onAnswer` is not called
- **AND** with `[[5], [0, 0, 7, 2], [0, 1]]` nothing is checked in question 1 (the index 5 does not exist), the options 1 and 3 of question 2 are checked, and in the radio question 3 only the last valid pick shows; `onAnswer` is called once with the fitted `[[], [0, 2], [1]]`, a rerender with a misfit `answer` calls nothing; on a fresh mount with a content of two questions and a rerender with a content of four questions it is called once with the answer fitted to the question count (missing questions `[]`, extra ones dropped), never twice for the same value, and only when `answer` does not already fit
- **AND** the picks live only in `answer`: the `View` keeps no picks of its own while `onAnswer` is given, and a press before the report effect is not overwritten by the old answer

#### Scenario: web-item-test/R5-S2 A press reports the picks by question in ascending option order
- **GIVEN** the controlled `View` of R5-S1 with `answer` `[[], [], []]` (a component test)
- **WHEN** the student presses the option 3 and then the option 1 of the radio question 1, the options 3, 1 and 2 of the checkbox question 2 in that order, and then the option 1 of question 2 again
- **THEN** `onAnswer` is called after each press with the whole array: the radio press gives `[[2], [], []]` and then `[[0], [], []]` (a radio holds one pick), the checkbox presses give `[[0], [2], []]`, `[[0], [0, 2], []]` and `[[0], [0, 1, 2], []]`, and the last press gives `[[0], [1, 2], []]`; the indexes of a question are always in ascending order
- **AND** the radio group of a question keeps its native keys (ArrowDown moves the checked radio and changes it once, Space toggles a checkbox), with no key handler of the page

#### Scenario: web-item-test/R5-S3 Send sends the picks of every question, `[]` for an unanswered one, with no client check
- **GIVEN** a lesson page with a test item of three questions (radio, checkbox, a radio question with no correct option) over the real backend, and a log of the requests (a browser test; its component part is over a stubbed lesson), UI language `en`
- **WHEN** the student presses "Check" with nothing picked, then picks "run" in question 1 and "red" and "blue" in question 2, then presses "Check"
- **THEN** both presses send a request (no `check` stops a send): the first body is `{"answer": [[], [], []]}` and the second `{"answer": [[0], [0, 2], []]}`, option indexes of the stored order, and the item shows the result of R6
- **AND** the entry has no `answerBody`, so the body is the default `{answer: value}`; the body is the one of the last pick, never `{answer: undefined}` or `null` for an unanswered question

#### Scenario: web-item-test/R5-S4 While busy or held every question is disabled and focus comes back
- **GIVEN** the item of R5-S3 on the lesson page with the `PUT` held (a browser test; the component part is over a stubbed lesson), and in a second run the answers read failing so that the frame is held
- **WHEN** the student presses "Check" with the focus on an option, while the request is pending, and after it ends
- **THEN** while the `PUT` is held every question is a natively disabled `<fieldset>` (so its "Clear choice" button is disabled too) and its rows have `--opacity-disabled`, `cursor: not-allowed` and no hover change, with the checked look kept (a marked row is dimmed whole, its icon included, and keeps its mark look), "Check" is disabled and reads "Checking…" («Проверка…») at its kept width, and the old result block is `aria-busy` and not dimmed
- **AND** after the request ends focus returns to the option that had it (enabled again), else to "Check"; in the held run the fieldsets and "Check" are natively disabled with no busy label; the options use `ui/Choice` unchanged, since the disabled state comes from the fieldset

#### Scenario: web-item-test/R5-S5 A 400 at a question marks its fieldset and shows its message
- **GIVEN** a lesson page with a test item of three questions, a student who loaded it, and then the teacher turns "Several answers are correct" off in question 2 through the API (real backend); the student has picked two options in question 2 and one option in each of the others and presses "Check" with the mouse (a browser test), UI language `en`, and in a second run `ru`
- **WHEN** the 400 arrives at `answer[1]`
- **THEN** only the fieldset of question 2 is marked: it has `aria-invalid="true"`, `tabindex="-1"` and an `aria-describedby` naming its hint and its message; the message stands under the options of that question (inside the fieldset, via `ui/UnitMessages` with `inset`: the alert icon and danger `--text-small` text, no number, no `role="alert"`), its text starting at the same inline position as the text of the option rows (within 1 CSS px, measured at 1280 and at 360 CSS px), and reads "This answer is not valid. Reload the lesson and answer this question again." («Этот ответ недопустим. Загрузите урок заново и снова ответьте на этот вопрос.»)
- **AND** focus is on that fieldset (the frame's first `[aria-invalid="true"]`); the test asserts the focus and the message and does not assert a focus ring, since `:focus-visible` shows a ring on a script focus only after a keyboard press, so the message is the visible cue, never colour alone (icon and text)
- **AND** the option rows get no danger border (a fieldset has no edge), the picks stay, no banner is shown and no other question is marked

#### Scenario: web-item-test/R5-S6 A message clears when its question's picks change
- **GIVEN** the `View` with `errors` `{1: ["INVALID_FORMAT"], 2: ["INVALID_TYPE"]}` over a content of three questions (a component test, `en` and `ru`); the browser run with several marked questions is R5-S9
- **WHEN** the component run shows the `View`, and then the student changes a pick of question 2, and then the frame gives a new `errors` object with the same codes
- **THEN** at first the fieldsets of questions 2 and 3 are marked, each with its message (every code at `answer[i]` reads the not-valid text of R5-S5, since the backend gives only INVALID_TYPE and INVALID_FORMAT there) and `aria-describedby` naming its hint and message; after the change question 2 has no `aria-invalid`, no `tabindex`, no message and its `aria-describedby` names the hint only, question 3 stays marked, and the next `errors` value marks both again
- **AND** the record of changed questions is derived during render from the identity of `errors`, never in an effect, so the frame's focus in the commit that applies the errors finds the marked fieldset

#### Scenario: web-item-test/R5-S7 A 400 at the answer, a missing item, a locked answer and any other failure are the frame's banners
- **GIVEN** the item of R5-S3 and the failures: a 400 at `answer` (the teacher added a question after the load, so the length is wrong), a 404, a 409 locked answer, a 413 and a network error, on the real backend or stubs
- **WHEN** the student presses "Check"
- **THEN** a 400 at `answer` shows the frame's item-changed banner with "Reload" (web-student-content R4-S11), no fieldset is marked and no message is shown; the other failures show the banners of web-student-content R4-S12 and R4-S13
- **AND** the picks stay in every case, and the entry adds no text of its own for these

#### Scenario: web-item-test/R5-S8 Enter on an option sends natively and the entry adds no key handler
- **GIVEN** the lesson page of R5-S3 in Chromium and in WebKit (a browser test)
- **WHEN** the student focuses a radio and then a checkbox and presses Enter
- **THEN** the form submits as it does for "Check" (a request is sent with the picks as they stand) and a result line appears, since the native radio and checkbox submit a form on Enter
- **AND** the entry has no `keydown` handler on the options, and Space and ArrowDown behave as in R3-S7

#### Scenario: web-item-test/R5-S9 The questions, messages and Send fit a phone in English and Russian
- **GIVEN** a test item of 25 questions with options of 100 letters with no space, and a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, with a 400 at several questions (a browser test, `phone-chrome` and `phone-safari`: the teacher turns "Several answers are correct" off in questions 2, 3 and 25 through the API after the page loaded, and the student has picked two options in each)
- **WHEN** the page is shown and the 400 is read
- **THEN** the fieldsets and rows are full width in one column, the messages wrap, "Check" is full width below 64rem, the page has no horizontal scroll, and the marked fieldset that has focus is not hidden by the tab bar
- **AND** a touch pointer shows no sticky hover border and the rows keep at least `--control-height`

#### Scenario: web-item-test/R5-S10 "Clear choice" clears a single-choice question in the answer form and nowhere else
- **GIVEN** the controlled `View` of R5-S1 (a component test, UI language `en` and `ru`), and in a browser test the item of R5-S3 with a question 3 that has no correct option, over the real backend
- **WHEN** the student looks at the questions with nothing picked, picks an option of question 1 (radio) and presses "Clear choice" («Сбросить выбор») of that question, picks again and presses "Check", reloads, and the `View` is shown without `onAnswer` (the editor preview and the lesson preview page)
- **THEN** each radio question holds one muted word button "Clear choice" (`type="button"`, named by the fieldset's group) under its options and the right-answer line or message, natively `disabled` while nothing is picked in that question, while busy and while held; a checkbox question has none; the press calls `onAnswer` once with the whole array and `[]` for that question, the other questions keep their picks, the radios are all unchecked, the button is `disabled` again, and focus is on the first radio of that question (not on `<body>`, not on the disabled button)
- **AND** a pick of question 3 sent and then cleared and sent again is right (`[]` is the right answer of a question with no correct option, R6-S3); after a reload the stored pick is checked and "Clear choice" is enabled; a press of it is a change of the question's picks, so it clears that question's message (R5-S6)
- **AND** the button is in the Tab order after its radio group and before the next fieldset, is at least `--control-height` high for a touch pointer, shows its focus ring whole and never touching a row or "Check", is `--space-inline` below the last of the options, the right-answer line and the message, carries no key handler, and the `View` without `onAnswer` has no "Clear choice" at all

### Requirement: R6 The result and the stored answer of a test item

A test item SHALL give the student no result rows. After a result each question is marked in place (web-student-content R5): single choice on the picked option, or at the legend with no pick; several answers at the legend only, options unmarked; a wrong question with "Right answer: ..." under its options. A changed item has the frame's note and no marks. The teacher's results page draws one stacked `ui/ResultRows` row per question, with no mark when `marks` is null (R7).

#### Scenario: web-item-test/R6-S1 A correct result has a row for every question
- **GIVEN** a lesson page with a test item (question 1 radio "Which word is a verb?" with "run" right; question 2 checkbox "Pick the colours" with "red" and "blue" right), an answer sent with "run", "red" and "blue", UI language `en`, and in a second run `ru` with a Russian item (a component test over a stubbed lesson, and a browser test over the real backend)
- **WHEN** the result is read back
- **THEN** the item line is "Correct" (icon and word) with no list "Result per question"; in question 1 the row of "run" is marked correct (success border and fill instead of the accent look, the `right` icon at its end) and the other options are not; in question 2 the `right` icon stands after the legend and every option keeps its look; there is no "Right answer" text
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per question" («Результат по вопросам») of two `layout="stacked"` rows, one `ResultRow` each: a `right` icon with the hidden word "Correct", the question text in weight 600, and "Your answer: red and blue" («Ваш ответ: красный и синий»), question 1 "Your answer: run", no "Right answer" line; the lists are joined with the conjunction of `Intl.ListFormat` in the content language (the UI language when the content language is malformed), the texts go through `PlainText` with the content `lang`, and `src/items/test/` holds no CSS rule for rows or messages: they are the CSS of `ui/ResultRows` and `ui/UnitMessages`

#### Scenario: web-item-test/R6-S2 A wrong result marks each question and gives the right options under a wrong one
- **GIVEN** the item of R6-S1 with an answer of "table" in question 1 and "red" in question 2, and a third question with an answer of an empty list, a real backend, UI language `en` and in a second run `ru`
- **WHEN** the result is read back
- **THEN** the item line is "Not correct" with no list; in question 1 the row of "table" is marked wrong (danger border and fill, the `wrong` icon), "run" is not marked, and "Right answer: run" stands under the options; in question 2 the `wrong` icon stands after the legend, neither "red" nor "blue" has status colours, and "Right answer: red and blue" stands under the options; the right options are the texts of `acceptedAnswers[i]` in the stored order, joined as in R6-S1, in a span with the content `lang` inside a line with the UI `lang`
- **AND** a correct question has no "Right answer" line, the line wraps anywhere and is never clamped, and every text is shown literally
- **AND** the `AnswerResult` of the teacher's results page shows the same facts as rows: question 1 `wrong` (the `wrong` icon in the danger text colour, the hidden word "Not correct") with "Your answer: table" and the muted "Right answer: run", question 2 `wrong` with "Your answer: red" and "Right answer: red and blue", the rows `--space-group` apart and the lines of a row at most `--space-adjacent` apart, their text wrapping anywhere, never clamped and shown literally

#### Scenario: web-item-test/R6-S3 An unanswered question reads "No answer" and a question with no correct option has its own wording
- **GIVEN** a test item whose single-choice question 3 has no correct option, answers of `[[0], [0, 2], []]` (right: the third question is right with nothing chosen), and of `[[0], [0, 2], [1]]` (wrong), a wrong answer with question 2 unanswered, and a wrong answer `[[0], [7, 9], []]` whose indexes of question 2 no longer exist in the content, UI language `en`, in a second run `ru` (component tests over the entry, a browser test over the real backend)
- **WHEN** the results are read back
- **THEN** on the lesson page question 3 of the first answer has the `right` icon at its legend, no marked option and no right-answer line; of the second its picked option is marked wrong with "Right answer: no option" («Правильный ответ: ни один вариант»), since its `acceptedAnswers[i]` is `[]`; an unanswered question 2 has the `wrong` icon at its legend and its right answer; question 2 of the fourth answer, whose stored picks the `View` cannot show, has no mark
- **AND** in the `AnswerResult` of the teacher's results page an empty `answer[i]`, a `null` element and a question with no valid pick read "No answer" («Нет ответа»), never "Your answer: " with an empty list; question 3 of the first answer is a `right` row with "No answer" and no right-answer line, of the second a `wrong` row with "Your answer: <the option>" and "Right answer: no option"; "no option" is used only for a wrong question whose accepted list is empty

#### Scenario: web-item-test/R6-S4 After a result the picks stay editable, the options carry no marks, and a new send replaces the rows
- **GIVEN** the wrong result of R6-S2 on the lesson page
- **WHEN** the student changes the pick in question 1, restores it, changes it again and presses "Check"
- **THEN** while question 1 differs from its checked picks, no option of it carries a mark, it has no mark icon and no right-answer line, the newly picked row has the usual checked look, question 2 keeps its mark, the item line is unchanged and no message is shown; restoring the pick brings the mark and line back
- **AND** after the new send is read back the marks and the line follow the new answer, and the old block stays `aria-busy` while the request runs

#### Scenario: web-item-test/R6-S5 Rows that do not line up are not drawn
- **GIVEN** the `AnswerResult` and the `View` of the entry (component tests) with a content of three questions, UI language `en`
- **WHEN** each is given `marks` of two entries, then `acceptedAnswers` of two arrays, then `answer` of two arrays, then a mark that is neither `correct` nor `wrong`, then an accepted list that is not a list of strings, then valid inputs of three questions
- **THEN** for each of the first five the `AnswerResult` renders nothing and the `View` marks nothing (the item line alone stays, the frame's), and for the last three rows and three marked questions are drawn; an `answer[i]` that is not an array is not a reason to hide the rows (that row reads "No answer")
- **AND** the check uses `isMarkList` and `isAcceptedList` of `items/resultUnits.ts`, and neither component throws, also for a content with no question

#### Scenario: web-item-test/R6-S6 A reload shows the stored picks and the result
- **GIVEN** a lesson page whose stored answer for the test item is `[[2], [0, 1], []]` with its result (a component test over the page, and a browser test over the real backend after a reload)
- **WHEN** the page is shown
- **THEN** the options 3 of question 1 and 1 and 2 of question 2 are checked, no message or banner is shown, nothing is announced for the picks, and the questions are marked as the stored `marks` say, with the right answer under a wrong one and no list
- **AND** the `View` is editable, and a stored answer whose indexes no longer exist (out of range, or two picks of a radio question) is fitted by dropping them, with no message until Check and no mark on such a question

#### Scenario: web-item-test/R6-S7 A changed item shows the note and no rows, and the picks that no longer exist are dropped
- **GIVEN** a stored answer sent before the teacher removed an option of question 2 and an option of another question, with `itemChanged` true and the marks and the accepted answers of the snapshot (a component test over the page, and a browser test over the real backend with two sessions), UI language `en` and `ru`
- **WHEN** the page is shown
- **THEN** the frame shows the neutral note "The teacher changed this item after your answer." above the item line, draws no rows and gives the `View` no checked result, so no option or legend is marked and no right answer is shown, while the `View` shows the stored picks that still exist
- **AND** a stored index that no longer exists is dropped silently (nothing checked in its place, no message until Check), and the entry has no `itemChanged` prop

#### Scenario: web-item-test/R6-S8 The rows fit a phone screen in English and Russian
- **GIVEN** a wrong result of a test item of 25 questions with options of 100 letters, single and several answers among them, a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, and the teacher's results page for that answer at 360 CSS px (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the result is shown
- **THEN** the questions are marked, a marked row's text wraps beside its icon, the legends and their icons and the right-answer lines wrap anywhere and are never clamped, and the page has no horizontal scroll
- **AND** "Check" is full width below 64rem
- **AND** on the teacher's results page the rows are one column, the question texts, answers and right-answer lines wrap anywhere and are never clamped, the text of a row starts under the result word, and the page has no horizontal scroll

#### Scenario: web-item-test/R6-S9 The teacher's results page shows the same rows, with no content language
- **GIVEN** a student's wrong answer to a test item and the teacher's results page `/courses/<courseId>/students/<studentId>/lessons/<lessonId>` at 1280 and 360 CSS px, UI language `en` and `ru`, with the course read failed so the page has no content language and passes `lang` `''` (a component test over `AnswerResultItem` with `lang` `''`, and a browser test that stubs the course read)
- **WHEN** the page is shown
- **THEN** the item shows its rows (marks with hidden words, the question, "Your answer" or "No answer", "Right answer" for a wrong question), the content is `project(payload)` of the stored payload, and no `lang` attribute is set on the texts since the language is `''`
- **AND** no code of the page changes, and a question that no longer lines up draws no rows

#### Scenario: web-item-test/R6-S10 Where the mark and its description sit
- **GIVEN** an answered test item with a single-choice question answered with no pick, a single-choice question answered wrong and a several-answers question answered wrong, and in a second run a `PUT` answering 400 with `errors` `answer[1]` `INVALID_FORMAT`, and in a third run the item is `locked` with the stored answer of the first (component tests and a browser test)
- **WHEN** the student reads the controls, picks an option in the first question and presses "Clear choice", unchecks and re-checks an option of the third, in the second run presses "Check", and in the third looks at the page
- **THEN** the first question has its icon at the legend and its "Not correct" and right answer in the `fieldset` description; the second has them in the description of its checked radio; the third in the `fieldset` description; every radio and checkbox keeps its accessible name, none has `aria-invalid`, and the icons are `aria-hidden`
- **AND** the pick removes the mark of the first question and "Clear choice" brings it back; unchecking removes the mark and right answer of the third and checking the same option again brings them back, in whatever order the options were pressed
- **AND** in the second run question 2 shows its message and no mark, the others keep theirs
- **AND** in the third run every radio and checkbox row has `--opacity-disabled`, a marked row whole with its icon (R5-S4), and keeps its mark, while the legend icons and the right-answer lines are not dimmed

### Requirement: R7 A test item with no right answers in the editor, for the student and for the teacher

The test editor SHALL have the checkbox "No right answers" for the whole item. While it is on, no option is or shows as correct, and every save sends `unchecked` true, or false when off (import region draft excepted). Attempts controls show only when neither draft nor saved item is unchecked; a hidden limit is neither unsaved nor sent. The student sends with "Send" and sees "Waiting for the teacher" with no marks; the teacher sees the chosen options per question, unmarked.

#### Scenario: web-item-test/R7-S1 The checkbox "No right answers" stands between Title and the questions
- **GIVEN** a saved test item with no `unchecked` property holding the question "What do you like to do on a free day?" (options "read", "cook", "walk", none marked), UI language `en`, and in a second run a Russian course and the UI language `ru` with «Как вы проводите свободный день?» («читаю», «готовлю», «гуляю») (a component test)
- **WHEN** the editor is shown
- **THEN** between the Title field and the group "Questions" stands one native checkbox "No right answers" («Без правильных ответов»), unchecked, described (`aria-describedby`) by a muted `--text-small` line "Students choose options and you check their answers. No option is marked as correct." («Ученики выбирают варианты, а вы проверяете ответы. Ни один вариант не отмечается как правильный.»)
- **AND** the questions of this item, which has no `unchecked`, look and behave as R1 says

#### Scenario: web-item-test/R7-S2 Every save of a test item sends `unchecked` as a boolean
- **GIVEN** a component test over the lesson page with stubbed requests and, one per run: (a) a stored item with no `unchecked`, only its title changed; (b) a stored item with `unchecked` null, only its title changed; (c) a stored unchecked item, only its title changed; (d) a stored item with no marks and no limit, the checkbox turned on; (e) a stored unchecked item, the checkbox turned off; (f) a new draft filled and saved; (g) a new draft with the checkbox turned on and saved
- **WHEN** the teacher presses "Save"
- **THEN** the one request's `payload.unchecked` is `false` in (a), (b), (e) and (f) and `true` in (c), (d) and (g), in every run a JSON boolean, never absent and never null
- **AND** in (c), (d) and (g) every option is sent with `correct` false

#### Scenario: web-item-test/R7-S3 A stored item without the flag does not become unsaved by itself
- **GIVEN** a saved item with no `unchecked` property, and in a second run one with `unchecked` null, with no marks and no limit (a component test)
- **WHEN** it is opened, then a letter is typed into an option and deleted again, then the checkbox "No right answers" is turned on and off again
- **THEN** on opening the note reads "Saved" and "Discard" is disabled
- **AND** after the deletion, and after the checkbox is off again, the note reads "Saved", "Discard" is disabled and leaving the item asks nothing
- **AND** the test entry's `normalisePayload` returns the same object each time it is given the same payload object, with or without the flag (a unit test), so the preview is not updated by a render alone

#### Scenario: web-item-test/R7-S4 With nothing to remove the checkbox goes on at once
- **GIVEN** a saved item with no option marked, no stored limit and nothing typed in "Number of attempts", and in a second run a new draft with no option marked (a component test)
- **WHEN** the teacher clicks "No right answers"
- **THEN** no dialog opens, the checkbox is checked and keeps focus, `onChange` is called once with `unchecked` true, and no request is sent

#### Scenario: web-item-test/R7-S5 Turning it on over a marked option or a limit asks first
- **GIVEN** a saved test item, UI language `en` and in a second set of runs `ru`, one run each for: (a) one marked option and no limit; (b) no mark and a stored limit 2; (c) no mark, no stored limit and "3" chosen in "Number of attempts", not saved (a component test)
- **WHEN** the teacher clicks "No right answers"
- **THEN** in every run a modal dialog named "Turn on “No right answers”?" («Включить «Без правильных ответов»?») opens with the body "The correct marks and the limit of attempts are removed. Students who already answered may then see the results of their checked answers." («Отметки правильных вариантов и ограничение числа попыток будут удалены. Тогда уже ответившие ученики могут увидеть результаты своих проверенных ответов.») as its description
- **AND** its buttons are "Cancel" («Отмена»), secondary, first and focused, then the danger "Turn on" («Включить»), and the dialog's close button
- **AND** while it is open the checkbox is unchecked, `onChange` is not called and no request is sent

#### Scenario: web-item-test/R7-S6 Cancel changes nothing and confirming removes the marks and the typed limit
- **GIVEN** the dialog of R7-S5 over an item with a marked option and a stored limit 2 with "3" chosen and not saved (a component test)
- **WHEN** the teacher in one run presses "Cancel", in a second run Escape, in a third the close button, and in a fourth "Turn on"
- **THEN** in the first three runs the dialog closes, the checkbox is unchecked and focused, the marks stay, the select still shows "3" and `onChange` was not called
- **AND** in the fourth run the checkbox is checked and focused, `onChange` is called once with `unchecked` true and every `correct` false, the typed limit is back to the stored 2 and the settings form holds no unsaved value, and no request of any kind is sent
- **AND** focus is never on `<body>`

#### Scenario: web-item-test/R7-S7 "Discard" restores the marks and the flag
- **GIVEN** an item with a marked option and the stored limit 2, the checkbox turned on through the dialog and not saved (a component test)
- **WHEN** the teacher presses "Discard" and then "Discard changes"
- **THEN** the checkbox is unchecked, the stored mark is back, "Number of attempts" shows "2", the note reads "Saved", and no request was sent

#### Scenario: web-item-test/R7-S8 What the editor hides while it is on, and what turning it off brings back
- **GIVEN** a saved item with a radio question and a question with "Several answers are correct" checked, each with a marked option, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the checkbox is turned on through the dialog, then turned off; and in a further run "Several answers are correct" of a question with two marked options is switched off first (the "kept" line of R1-S8 shows), then the checkbox is turned on and off
- **THEN** while on, no question has a mark radio or checkbox, the headings "Correct" and "Option", "Clear correct option", the no-correct line or the "kept" line of R1-S8; each option row is its text input and "Remove option", and no question group is described by a missing line
- **AND** while on, the group's hint reads "Add 1 to 25 questions. Each has 2 to 10 options. A question is up to 500 characters, an option up to 100." («Добавьте от 1 до 25 вопросов. В каждом от 2 до 10 вариантов. Длина вопроса до 500 символов, варианта до 100.») and each question's multiple checkbox reads "Several options can be chosen" («Можно выбрать несколько вариантов»), still checked for the second question only and usable
- **AND** turning it off asks nothing; the marks come back as controls with no option marked, the no-correct line shows, the labels and hint of R1-S2 return and `multiple` of both questions is what it was, also after it was changed while on
- **AND** in the further run neither the "kept" line nor its hidden status comes back after the checkbox is off, since turning it on removed the marks the line spoke of

#### Scenario: web-item-test/R7-S9 The check before Save still refuses what it refused
- **GIVEN** an unchecked item, one run with a blank option and one with a repeated option text, and one valid run with no marks (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first two runs no request is sent and the message of R2-S1 or R2-S2 shows under the input
- **AND** in the third run one request is sent and no message asks for a correct option

#### Scenario: web-item-test/R7-S10 The attempts select and preview line need both the draft and the saved item checked
- **GIVEN** a saved checked item with a mark, the stored limit 2 and the hint "Look", and a component test over the lesson page with stubbed saves whose answers hold `maxAttempts` null after the first Save
- **WHEN** the checkbox is turned on and confirmed, "Save" is pressed, the checkbox is turned off, "Save" is pressed again; and in a further run the checkbox is turned on and off again with no Save
- **THEN** while the draft is unchecked and after the first Save there is no select "Number of attempts" and no line "Attempt 1 of N" in the preview; the settings form reads "Hint", "Save hint", keeps "Look" and sends only the hint
- **AND** after the checkbox is turned off, before the second Save, both are still absent; after the second Save the select is back with "No limit" and there is no attempt line until a limit is chosen
- **AND** in the further run the select returns at once showing the stored "2" with "Attempt 1 of 2", and no `PUT` or `DELETE` of attempts is sent in any run

#### Scenario: web-item-test/R7-S11 Saving an unchecked item with a typed limit leaves nothing unsaved, against the real backend
- **GIVEN** the real backend, a test item with a marked option and the stored limit 2, "3" chosen and not saved
- **WHEN** the teacher turns "No right answers" on, confirms, presses "Save", and reloads the page
- **THEN** the item is saved with `unchecked` true, no option correct and `maxAttempts` null, the note reads "Saved" and choosing another item asks nothing
- **AND** after the reload the checkbox is checked and there is no "Number of attempts"

#### Scenario: web-item-test/R7-S12 An unchecked item's button reads "Send"
- **GIVEN** a student's lesson page with an unchecked test item and a checked one (a component test over stubbed requests, `PUT` held), UI language `en` and `ru`, and in a further run the unchecked item on the homework page
- **WHEN** the student presses the button of the unchecked item with nothing chosen
- **THEN** before the press it reads "Send" («Отправить») and the checked item's "Check"; while held it reads "Sending…" («Отправка…»), is disabled with `aria-busy="true"`, and one `PUT` with `{"answer": [[]]}` for its one question was sent
- **AND** in a further run on the live lesson page (a component test over stubbed requests) the button of the unchecked item reads "Send" and, while held, "Sending…", and on the homework page it keeps the label "Save" it has today

#### Scenario: web-item-test/R7-S13 After sending, the student waits for the teacher and sees no marks
- **GIVEN** a student's lesson with an unchecked test item of a radio and a several-options question, English content and in a second run Russian content (a component test over the lesson page with stubbed requests, and a browser test over the real backend)
- **WHEN** the student picks "read" and, in the second question, two options, presses "Send", reloads, changes a pick and presses "Send" again
- **THEN** after each send the item line reads "Waiting for the teacher" («Ждёт проверки учителем») and is announced once, the picks stay checked, no option or legend is marked, no "Right answer" line and no result list is shown, and "Send" stays
- **AND** after the reload the stored picks are checked with the same line, and "Answer again" is offered as for any waiting answer

#### Scenario: web-item-test/R7-S14 The teacher sees the chosen options, one row per question, with no mark
- **GIVEN** a stored answer to an unchecked item of three questions, `[[0], [0, 2], []]` with `marks` and `acceptedAnswers` null (a component test of the `AnswerResult`; a browser test over the teacher's results page), UI language `en` and `ru`
- **WHEN** it is shown
- **THEN** an ordered list named "Answer per question" («Ответ по каждому вопросу») holds three stacked rows: the question text in weight 600 and "Your answer: read", "Your answer: read and walk" joined as in R6-S1, and "No answer" («Нет ответа»), with no mark icon, no hidden word "Correct" or "Not correct" and no "Right answer" line
- **AND** the homework review and the live answers panel draw the same rows, since they use the same component

#### Scenario: web-item-test/R7-S15 A verdict keeps the unmarked rows
- **GIVEN** the answer of R7-S14 with the teacher's verdict `correct`, and in a second run `wrong`, `marks` and `acceptedAnswers` still null (a component test over `AnswerResultItem`)
- **WHEN** it is shown
- **THEN** the item line reads "Correct", or "Not correct", and the rows of R7-S14 are unchanged, with no mark and no right answer

#### Scenario: web-item-test/R7-S16 A snapshot from before the switch, a changed item and rows that do not line up
- **GIVEN** component tests of the `AnswerResult` with: (a) a checked answer sent before the item became unchecked, with its marks, accepted answers and snapshot; (b) through `AnswerResultItem`, given as `payload` the snapshot of an unchecked answer with null `marks`, which picked an option the present item no longer has; (c) null `marks` with an accepted list; (d) marks with null `acceptedAnswers`; (e) null both with an `answer` of another length than the questions
- **WHEN** each is rendered
- **THEN** (a) draws the marked rows of R6-S2 with "Result per question", and (b) draws unmarked rows with the texts of the snapshot, that of the dropped option among them
- **AND** (c), (d) and (e) render nothing, and on the student page a changed item keeps the note of R6-S7

#### Scenario: web-item-test/R7-S17 An item stored as unchecked opens with nothing about correct answers
- **GIVEN** a stored test item with `unchecked` true, a radio question and a question with "Several answers are correct" checked, no option marked, a hint "Look" and, as a stubbed state the backend never stores, `maxAttempts` 2, UI language `en` and in a second run `ru` (a component test over the lesson page)
- **WHEN** the item is opened and nothing is pressed
- **THEN** the checkbox "No right answers" is checked, no question has a mark radio or checkbox, the headings "Correct" and "Option", "Clear correct option" or the no-correct line, the group's hint is the one of R7-S8, each multiple checkbox reads "Several options can be chosen" («Можно выбрать несколько вариантов»), and the note reads "Saved"
- **AND** the settings form is headed "Hint" with "Save hint" and no select "Number of attempts", and the preview has "Show hint" and no line "Attempt 1 of 2"

#### Scenario: web-item-test/R7-S18 A limit save that answers after the checkbox is on leaves nothing hidden unsaved
- **GIVEN** a saved checked item with no option marked and the stored limit 2, "3" chosen, "Save hint and attempts" pressed and its `PUT` held (a component test over the lesson page)
- **WHEN** the teacher turns "No right answers" on, presses "Turn on", the `PUT` is answered with `maxAttempts` 3, "Save hint" is pressed with the hint untouched, then "Save", answered with `unchecked` true and `maxAttempts` null, and then the teacher turns the checkbox off and presses "Save" again
- **THEN** after the `PUT` answer the settings form reads no unsaved value and "Save hint" sends no request
- **AND** after the first "Save" the note reads "Saved" and choosing another item would ask nothing; after the second "Save" the select reads "No limit"
- **AND** no `PUT` or `DELETE` of attempts is sent after the first one
- **AND** in a further run the checkbox is turned off right after the `PUT` answer, before any "Save": the select shows "2" and the form reads an unsaved value, so what is unsaved is visible
- **AND** in another run the held `PUT` and then the list read fail: while the checkbox is on the form reads no unsaved value and "Save hint" sends no attempts request

#### Scenario: web-item-test/R7-S19 An item saved as unchecked elsewhere drops the typed limit
- **GIVEN** a saved checked item with no option marked and the stored limit 2, "3" chosen and not saved (a component test over the lesson page)
- **WHEN** the listed item becomes one saved as unchecked by another tab (`unchecked` true, `maxAttempts` null, as the stubbed answer of the "Hidden from students" call), then "Save hint" is pressed, then a hint is typed and "Save hint" pressed again
- **THEN** the select is gone, the settings form reads no unsaved value and leaving the item asks nothing, and the first press sends no request
- **AND** the second press sends only the hint, and after the checkbox is turned off and "Save" pressed the select reads "No limit", never "3"

### Requirement: R8 The unchecked test item in Russian, on phones and by keyboard

The checkbox, its dialog, the unchecked student view and the teacher's rows SHALL be in the UI language, English or Russian, work by keyboard alone with focus never lost, and fit 360 CSS px without horizontal scroll, long texts wrapping and never clamped.

#### Scenario: web-item-test/R8-S1 Every new string exists in English and Russian
- **GIVEN** the bundles `en` and `ru` and the new keys of the checkbox, its description, the dialog, the hint, the multiple checkbox and the rows' list (a unit test)
- **WHEN** they are read
- **THEN** each key has a non-empty text in both, the dialog body in `en` is "The correct marks and the limit of attempts are removed. Students who already answered may then see the results of their checked answers."
- **AND** in every new Russian text a one-letter word is followed by U+00A0

#### Scenario: web-item-test/R8-S2 The editor and dialog work by keyboard
- **GIVEN** a saved item with a marked option, in Chromium and in WebKit (a browser test), UI language `en`
- **WHEN** the teacher tabs from Title, presses Space on "No right answers", then Escape, then Space again, Tab and Enter
- **THEN** the checkbox is the next stop after Title and before the first question's text; Space opens the dialog with focus on "Cancel"; Escape closes it with focus on the checkbox, unchecked
- **AND** Tab goes to "Turn on" and Enter turns it on with focus on the checkbox, checked, and the Tab order of a question is its text, "Several options can be chosen", then each option's input and "Remove option"

#### Scenario: web-item-test/R8-S3 The editor and dialog fit a phone
- **GIVEN** an item with a marked option and long question and option texts, one of 100 letters with no space, at 360 CSS px, UI language `ru` (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the dialog is opened, confirmed and the editor is read
- **THEN** the dialog's texts wrap and its buttons are reachable, the description wraps, the option rows stay one line each, and the page has no horizontal scroll
- **AND** the focused checkbox is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-test/R8-S4 The student view and the teacher's rows fit a phone
- **GIVEN** an unchecked test item with long option texts, one of 100 letters with no space, answered, the student's lesson page and the teacher's results page at 360 CSS px, UI language `en` and `ru` (a browser test)
- **WHEN** both pages are shown
- **THEN** "Send" is full width, the waiting line and the rows wrap, texts are never clamped, and neither page has a horizontal scroll
