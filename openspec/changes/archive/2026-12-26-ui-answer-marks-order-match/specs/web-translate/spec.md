# Spec Delta

## MODIFIED Requirements

### Requirement: R1 A selection in item text offers a Translate button and a press sends one request

On the student lesson, live and homework pages and the teacher preview, a selection in item text that is one stored string SHALL offer "Translate", only when the course has a target language not the reader's native one. Selected words are completed to whole words. Only a press SHALL post `{selection, context}` to the translate endpoint; over 10 words or 100 UTF-16 units the button is `aria-disabled` with a hint. A selection over two blocks or items, or partly in unmarked text, offers nothing.

#### Scenario: web-translate/R1-S1 A selection sends nothing and one press sends one request
- **GIVEN** a student with native language `ru` on an open lesson of an `en` target course with a theory item "I like green apples."
- **WHEN** the student selects "green apples", waits, selects "like" and then presses "Translate"
- **THEN** before the press no translate and no vocabulary request is sent and the button "Translate" is shown
- **AND** the press sends exactly one `POST`, and a second press while the panel is open sends no other

#### Scenario: web-translate/R1-S2 The lesson page sends the selection and its context to the student endpoint
- **GIVEN** the lesson page of course `c1`, lesson `l1`, with item `i1` whose text is "I like green apples.\n\nThey are sweet."
- **WHEN** the student selects "en app" inside "green apples" and presses "Translate"
- **THEN** one `POST /api/student/courses/c1/lessons/l1/items/i1/translate` is sent with the body exactly `{"selection": "green apples", "context": "I like green apples."}`
- **AND** in both values each run of whitespace is one space and the ends are trimmed

#### Scenario: web-translate/R1-S3 The homework page uses the lesson of the item
- **GIVEN** a homework of course `c1` with item `i2` of lesson `l2` and item `i3` of lesson `l3`
- **WHEN** the student translates a word in each
- **THEN** the requests go to `/api/student/courses/c1/lessons/l2/items/i2/translate` and `/api/student/courses/c1/lessons/l3/items/i3/translate`

#### Scenario: web-translate/R1-S4 The teacher preview sends to the teacher endpoint with the part
- **GIVEN** a teacher with native language `ru` on the preview of lesson `l1` of an `en` target course `c1`, with item `i1` in part `p2`
- **WHEN** the teacher selects a word of it and presses "Translate"
- **THEN** one `POST /api/teacher/courses/c1/lessons/l1/parts/p2/items/i1/translate` is sent with `{selection, context}`

#### Scenario: web-translate/R1-S5 Titles and prose of an item are offered
- **GIVEN** items of each type below, as the student page shows them (audio with its shown script open)
- **WHEN** a word is selected in each listed text, one at a time
- **THEN** "Translate" is shown for:
  - every type: the item title
  - theory: the text
  - free text and photo answer: the prompt
  - voice recording: the prompt and the text to read
  - audio: the script
  - video and embed: the title of the video or activity
  - link: the note, and the link title only when it is not a link
  - image: the caption
  - word list: a word of the word column

#### Scenario: web-translate/R1-S6 Sentences with gaps are offered segment by segment
- **GIVEN** a gap-fill, a dropdown and a word-box item, each "I like " gap " apples every day."
- **WHEN** the student selects "apples" in each and presses "Translate", one at a time
- **THEN** "Translate" is shown, and the `context` sent is "apples every day.", the one text segment that holds the selection, with nothing of the other segment or of the gap

#### Scenario: web-translate/R1-S7 Questions, statements, options, hints and column titles are offered
- **GIVEN** items of each type below, unanswered, on the student page
- **WHEN** a word is selected in each listed text, one at a time
- **THEN** "Translate" is shown, and the `context` sent is that one text, for:
  - test: a question and the text of an option
  - true or false: a statement
  - numeric: the text of a question
  - reorder: the hint of an exercise
  - sort: the title of a column

#### Scenario: web-translate/R1-S8 Result rows offer the stored strings only
- **GIVEN** checked items on the student page that show result rows
- **WHEN** a word is selected in each listed value, one at a time
- **THEN** "Translate" is shown, with that one value as `context`, for:
  - picture labels in "drag" and "pick" mode: the sent label and the right label
- **AND** no button is shown for a sent or right label of picture labels in "type" mode

#### Scenario: web-translate/R1-S9 Other text offers nothing
- **GIVEN** the student lesson page, the homework page and the preview with items of all types, one of them answered and commented, and a closed homework item
- **WHEN** a word is selected, one at a time, in each of: a lesson or part title; the text of a button (reorder, sort, matching and word-box chips) or of a select; an input or a textarea; the item-level hint; a typed answer, an accepted answer that is not one stored string (shown inside a view or joined; the right answers of R1-S8 and R1-S27 are offered) or a joined value; a teacher's comment, a verdict or the attempts line; a UI label; the translation column of a word list; the alt text shown for an image; the title of a closed homework item
- **THEN** no "Translate" button is shown and no request is sent
- **AND** the preview shows no hidden audio script to select

#### Scenario: web-translate/R1-S10 A selection is completed to whole words
- **GIVEN** the texts "Don't tell my mother-in-law." and «Молоко\u0301 в стакане.» (with a combining stress mark)
- **WHEN** the reader selects "on" inside "Don't", "law" inside "mother-in-law" and «око» inside «Молоко́», one at a time, and presses "Translate"
- **THEN** the `selection` sent is "Don't", "mother-in-law" (without the full stop) and «Молоко\u0301»
- **AND** a selection that holds no word, such as ", " or " — ", shows no button

#### Scenario: web-translate/R1-S11 The context is the nearest block
- **GIVEN** a theory item with a heading, two paragraphs, a list with two items and a table with two cells
- **WHEN** the reader selects a word in each of the heading, a paragraph, a list item and a cell, and presses "Translate"
- **THEN** the `context` is the text of that heading, paragraph, list item or cell alone

#### Scenario: web-translate/R1-S12 Added text and formulas are left out and a line break is a space
- **GIVEN** the paragraph "Read the [guide](https://example.com) about $x^2$ today," followed after a line break by "then rest."
- **WHEN** the reader selects from "guide" to "then" and presses "Translate", and in a second run selects only the formula
- **THEN** the `selection` is "guide about today, then" and the `context` "Read the guide about today, then rest.", with no "(opens in a new tab)" («(откроется в новой вкладке)») and nothing of the formula
- **AND** the selection of only the formula shows no button

#### Scenario: web-translate/R1-S13 A triple click is one block
- **GIVEN** two paragraphs "Green apples are sweet." and "Pears too."
- **WHEN** the selection starts at the start of the first and ends at offset 0 of the second, as a triple click leaves it
- **THEN** "Translate" is shown and the `selection` and `context` are the first paragraph

#### Scenario: web-translate/R1-S14 Two blocks, two items or unmarked text offer nothing
- **GIVEN** a lesson with two items, the first with two paragraphs and a gap-fill sentence
- **WHEN** the reader selects across the two paragraphs, across two items, across a gap over two text segments, from a statement into its "True" label and from a text into the item's hint, one at a time
- **THEN** no button is shown and no request is sent

#### Scenario: web-translate/R1-S15 A long block is cut to a window of whole words
- **GIVEN** a paragraph of 300 words, and in a second run one of 60 words of 20 characters each
- **WHEN** the reader selects a word in the middle, in further runs at the very start and at the very end, and presses "Translate"
- **THEN** the `context` is a run of whole words of the paragraph that holds the selection, of at most 120 words and at most 600 UTF-16 units, and one more whole word on either side would pass a limit or does not exist
- **AND** a paragraph within both limits is sent whole

#### Scenario: web-translate/R1-S16 The limits of a selection
- **GIVEN** a block with short words, one word of 100 letters and one of 101
- **WHEN** the reader selects 10 words, 11 words, the 100-letter word and the 101-letter word, one at a time, and presses the button
- **THEN** for 10 words and 100 units the request is sent
- **AND** for 11 words the button is `aria-disabled="true"`, still focusable, described by "Select 10 words or fewer." («Выделите не больше 10 слов.»), and a press sends nothing
- **AND** for 101 units the same, with "Select a shorter passage." («Выделите фрагмент короче.»)

#### Scenario: web-translate/R1-S17 Where translation does not apply there is no button
- **GIVEN** in separate runs: a course with no target language; a reader whose native language equals the target language; an admin, who has no native language; a student page whose course list request fails
- **WHEN** words of an item are selected
- **THEN** no "Translate" button is shown, no request is sent, and no error about translation is shown

#### Scenario: web-translate/R1-S18 A mouse drag over an option does not pick it
- **GIVEN** an unanswered test item with options, and a numeric item whose question is the label of its input
- **WHEN** a press whose `pointerdown` on the label is a mouse ends in a `click` with a non-empty selection inside an option's label, and one inside the question label
- **THEN** each `click` has its default action prevented, so the option is not checked or unchecked and the label does not focus the input, and "Translate" is shown
- **AND** a mouse click with no selection checks the option as before
- **AND** a mouse click on the control itself is never prevented, whatever is selected in its label

#### Scenario: web-translate/R1-S19 Touch and keyboard picks are not suppressed
- **GIVEN** a non-empty selection inside an option's label
- **WHEN** the reader taps the option by touch (a touch `pointerdown`, then the `click`), and in a second run presses Space on its focused control
- **THEN** the option is checked

#### Scenario: web-translate/R1-S20 The press uses what was selected when the button appeared
- **GIVEN** "Translate" shown for "green apples"
- **WHEN** the browser selection collapses as the button is pressed, and in a second run the item re-renders before the press
- **THEN** the button is still there, and the press sends `selection` "green apples" with the context captured with it

#### Scenario: web-translate/R1-S21 A locked item still offers a working button
- **GIVEN** a test item and a true or false item whose controls are disabled (a sent homework, or a Check in flight or held)
- **WHEN** the reader selects a word of an option or a statement
- **THEN** "Translate" is enabled and a press sends the request

#### Scenario: web-translate/R1-S22 The button stands by the selection
- **GIVEN** the lesson page at 1280x800 and at a phone width
- **WHEN** words are selected in the middle of the window, and then in the last visible line
- **THEN** in the middle the button is below the end of the selection and does not cover it, and no other element moved
- **AND** in the last line at 1280 it is above the selection
- **AND** in the last line at the phone width it is not flipped: it starts below the selection's end where the room above the tab bar holds it, and otherwise its bottom edge is the top of the tab bar; it may cover lesson text below the selection's line and never the tab bar
- **AND** with a hint beside it, the button, not the hint, ends where the selection ends, as far as the window allows
- **AND** on the homework page at 1280, where the button or the popover would reach the sticky homework bar and there is room above the selection, it is above the selection; with no room above, it stays inside the window

#### Scenario: web-translate/R1-S23 A double click on a word in an option acts as one click on it
- **GIVEN** an unanswered test item, one with radios and another option picked, in a second run one with checkboxes and that option not ticked, and in a third run ticked
- **WHEN** the reader double-clicks a word of an option with the mouse
- **THEN** the first click picks the radio in place of the earlier pick, ticks the checkbox in the second run and unticks it in the third; the second click is suppressed and changes nothing, and "Translate" is shown
- **AND** no answer is sent until the answer button is pressed

#### Scenario: web-translate/R1-S24 The button leaves a fieldset that is disabled later
- **GIVEN** "Translate" shown after the label of an option of an enabled test item
- **WHEN** the item's fieldset becomes disabled, by a Check in flight or a lock
- **THEN** the button follows the `fieldset`, is enabled, keeps focus if it had it, and a press sends the request

#### Scenario: web-translate/R1-S25 A touch selection that ends in pointercancel offers the button
- **GIVEN** a touch `pointerdown` on an item's text and a selection made while it is down
- **WHEN** the pointer ends with `pointercancel` and no `pointerup`, as a long press or a handle drag may
- **THEN** "Translate" is shown

#### Scenario: web-translate/R1-S26 The live lesson page uses the ids of its session
- **GIVEN** a student with native language `ru` on `/student/live`, where the session read gives `courseId` `c1` of an `en` target course and `lessonId` `l1`, and the lesson has the item `i1` with the text "I like green apples."
- **WHEN** the student selects "green apples", presses "Translate", and after the translation "зелёные яблоки" presses "Add to dictionary"
- **THEN** one `POST /api/student/courses/c1/lessons/l1/items/i1/translate` is sent with exactly `{"selection": "green apples", "context": "I like green apples."}`
- **AND** one `POST /api/student/vocabulary` is sent with `courseId` `c1`, `lessonId` `l1`, `itemId` `i1`, `text` "green apples", `translation` "зелёные яблоки" and `context` "I like green apples."

#### Scenario: web-translate/R1-S27 Right answers marked in place offer the stored strings only
- **GIVEN** checked items on the student page that mark in place, with wrong units
- **WHEN** a word is selected in each listed value, one at a time
- **THEN** "Translate" is shown, with that one value as `context`, for:
  - matching: the right match under a wrong left item
  - sort: the right column title under a wrong word, when the teacher gave it
  - reorder in sentence mode: each sentence of the right order
- **AND** no button is shown for a sent value inside a button (a left item, a match, a sorted word), a joined right order of words or letters, or an untitled column name
