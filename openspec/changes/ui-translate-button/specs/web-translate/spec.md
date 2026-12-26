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
- **GIVEN** the lesson page at 1280x800
- **WHEN** words are selected in the middle of the window, and then in the first visible line
- **THEN** in the middle the button is above the whole selection (every line of it), does not cover it, and no other element moved
- **AND** in the first line, with no room above, it is below the end of the selection
- **AND** with no room above and none below (above the bottom bars), it stays inside the window
- **AND** with a hint beside it, the button, not the hint, ends where the selection ends, as far as the window allows
- **AND** a button above the words stays clear of the bottom bars and inside the window, also while the words themselves are behind a bar
- **AND** on the homework page, where the popover would reach the sticky homework bar and there is room above, the popover is above, beyond the button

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

#### Scenario: web-translate/R1-S28 Below 64rem the button is docked at the inline end
- **GIVEN** a page with item text at a phone width, with no bottom bar
- **WHEN** words are selected in the middle of the window
- **THEN** the button is docked: its bottom edge is 12 px above the tab bar and its end 8 px from the window's inline end, and no other element moved
- **AND** with a hint, the docked box ends there too, also when the hint wraps to a second line
- **AND** where the selection's bounds, with the gap, meet the docked box (the hint included), the button stands above the selection, ending where the selection ends as far as the window allows
- **AND** where they meet it and there is no room above the selection, the button stays docked
- **AND** while the words are scrolled out of the window the button is not shown, as before

#### Scenario: web-translate/R1-S29 A change of the bottom bars places the button again
- **GIVEN** the button shown, docked at a phone width, and in a second run by the selection at 1280
- **WHEN** a bottom bar (such as the live session banner) appears where the button stands, changes its height or goes, with no scroll and no resize of the window
- **THEN** the button is placed again by the rules of R1-S22, R1-S28 and R4-S2, so it does not cover a bar that appeared or grew
- **AND** an open popover at 1280 is placed again too, by its unchanged placement rule

#### Scenario: web-translate/R1-S30 The gap is kept from the fields of the line
- **GIVEN** a gap-fill sentence with its input, a dropdown sentence with its select, and a word-box sentence with its gap button
- **WHEN** words are selected in a line of each that holds the field
- **THEN** the 12 px between the button and the selection are measured from the words and from the fields of that line that overlap them vertically, above and below
- **AND** the popover keeps its gap from the same bounds
- **AND** the fields change neither the horizontal place of the button nor that of the popover, and the button's own element does not count as a field

### Requirement: R4 The panel works on a phone, by keyboard, with assistive technology and in Russian

Below 64rem the panel SHALL be a sheet above the tab bar, from 64rem a popover. The button is reachable by Tab after its text and stays while its panel is open or it has focus, until Escape or close. Focus moves into the panel on open; Escape and close remove both and focus the item; Tab out returns it to the button or item; never to `<body>`. A completed outside press closes it, focus staying there. One panel at a time. Results and errors are announced; every UI string is in `en` and `ru`.

#### Scenario: web-translate/R4-S1 A sheet on a phone and a popover on a desktop
- **GIVEN** the lesson page with a long translation and the UI language `ru`, at 360 CSS px and at 1280
- **WHEN** the panel is open
- **THEN** at 360 it spans the width, its bottom edge is the top of the tab bar, it is at most half the window high and scrolls inside, and the page has no horizontal scroll and no clipped button
- **AND** at 1280 it is a box of at most `--picker-width` near the selection, wholly inside the window
- **AND** at 1280 it stands below the selection where it fits there; where it fits only above "Translate", it stands there; where it fits on neither side, it stays inside the window
- **AND** where the window has room for it below or above the button, it does not cover "Translate"

#### Scenario: web-translate/R4-S2 The homework bar and the tab bar do not hide the button or the sheet
- **GIVEN** a homework page at 360 CSS px with a selected word at the start of the lowest visible line above the sticky bar
- **WHEN** the button is shown and then pressed
- **THEN** the button and the whole sheet are on top: neither the tab bar nor the homework bar covers any part of them
- **AND** unless the selection meets the docked box (R1-S28), below 64rem the button is docked 12 px above the highest of the shown bottom bars (homework bar, follow bar, live session banner), and never over the tab bar; it may cover lesson text
- **AND** a bar counts only while the docked box fits above it: where the homework bar has ridden up near the top of the window, the button, where docked, stands above the next bar or the tab bar

#### Scenario: web-translate/R4-S3 The button follows its text in the tab order
- **GIVEN** a selection in an item's paragraph, and in a second run in a test option
- **WHEN** the reader presses Tab from the selection
- **THEN** "Translate" is the next element after the marked text in the document (after the whole label for an option), reached by Tab and shown with the focus ring
- **AND** it did not take focus when it appeared
- **AND** this holds when focus is on the page or on a container of the text, which is what a mouse selection leaves, in an option too: one Tab, also with Alt held (Option+Tab), then focuses "Translate" with the focus ring and without scrolling the page
- **AND** the same from a focused formula of the marked text that is not a tab stop (`tabindex="-1"`)

#### Scenario: web-translate/R4-S4 Focus on open, Escape and close
- **GIVEN** the button shown
- **WHEN** the reader presses it, and then presses Escape, and in a second run the close button
- **THEN** on open focus is on the dialog, whose controls follow in the order close, then "Try again" or "Add to dictionary"
- **AND** Escape and close remove the dialog and "Translate" and put focus on the item, not on `<body>`
- **AND** a later press that leaves the same words selected, or the same range set again with no other selection settled between, brings no button back
- **AND** in a third run the browser selection collapses at the press: "Translate" stays while the panel is open, and Escape or close removes it too

#### Scenario: web-translate/R4-S5 Tab out closes the panel
- **WHEN** Tab is pressed on the last control of the dialog, and in a second run Shift+Tab on the dialog or its first control
- **THEN** the dialog closes and focus is on "Translate"
- **AND** where "Translate" is gone because the item was read again, Tab out puts focus on the item
- **AND** where the browser selection had collapsed at the press, "Translate" stays while it has focus and goes after it loses it

#### Scenario: web-translate/R4-S6 A press outside closes and keeps the focus there
- **GIVEN** an open panel
- **WHEN** the reader presses on an input of another item, and in a second run presses inside the panel and selects its text
- **THEN** the panel closes and focus is in the input; in the second run the panel stays open and no new button is offered

#### Scenario: web-translate/R4-S7 Focus is never lost to the page
- **GIVEN** an open panel whose "Translate" button is gone because the item was read again
- **WHEN** the reader presses Escape
- **THEN** focus is on the item, not on `<body>`
- **AND** before that, the captured words being gone, the open panel keeps its last position
- **AND** with only the button shown, Escape hides it, and if it had focus, focus is on the item

#### Scenario: web-translate/R4-S8 One panel at a time
- **GIVEN** an open panel
- **WHEN** other words are selected with the keyboard and "Translate" is pressed
- **THEN** at every moment at most one dialog exists, and the new one quotes the new words
- **AND** if focus was in the panel when the new words were selected, that panel closes and focus is on "Translate", not on `<body>`
- **AND** where that button is gone because the item was read again, focus is on the item

#### Scenario: web-translate/R4-S9 The result is announced in its language
- **GIVEN** an open panel with a held request
- **WHEN** the answer arrives, and in other runs an error or "In your dictionary" appears
- **THEN** a status region that was in the dialog before the answer then holds the translation in an element with `lang` of the native language; an error is a `role="alert"`
- **AND** a student's "In your dictionary" appears, in the UI language, in a status region of its own that was in the dialog since it opened
- **AND** the lesson page with no selection has no live region that it did not have before

#### Scenario: web-translate/R4-S10 Russian interface
- **GIVEN** the UI language `ru`
- **WHEN** the button, the hints, the loading state, the result, each error and the add states are shown
- **THEN** they read «Перевести», «Выделите не больше 10 слов.», «Выделите фрагмент короче.», «Перевод», «Перевод…», «Закрыть перевод», «Английский – Русский», «Переводы на сегодня закончились. Лимит обновится в полночь по UTC.», «Перевод сейчас недоступен.», «Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.», «Для этого курса перевод недоступен.», «Не удалось перевести эти слова. Выделите другие слова. Если урок изменился, обновите страницу.», «Этот элемент больше недоступен.», «Добавить в словарь», «Добавление…», «В вашем словаре», «Словарь заполнен. Удалите ненужные слова и повторите попытку.», «Не удалось добавить в словарь. Попробуйте ещё раз.» and «Повторить попытку», with no English string

#### Scenario: web-translate/R4-S11 A scroll that starts outside does not close the panel
- **GIVEN** an open panel with a held request
- **WHEN** a touch `pointerdown` outside it ends with `pointercancel`, or the page scrolls before the `pointerup`, and in a second run a press outside is completed on "Translate"
- **THEN** the panel stays open and the request is not aborted

#### Scenario: web-translate/R4-S12 Where Tab stays native
- **GIVEN** a selection in item text with "Translate" shown
- **WHEN** Tab is pressed with focus in a control that does not contain all the selected words (a link, an input, the radio of the option) or in a `tabindex="-1"` element outside the marked text that does not contain them (a heading, another item's frame), and in other runs, with focus on the page or a container of the text, with Shift, Ctrl or Meta held
- **THEN** the key keeps its native behaviour: it is not suppressed and the app does not move focus
- **AND** the same with no button shown (nothing selected, or hidden by Escape) and focus on the page or a container of the text
- **AND** with the panel open and focus on the page or a container of the text, the rule of R4-S3 for such a focus does not apply; Tab inside the dialog stays as R4-S5 says
- **AND** with focus on the page or a container of the text, where another handler has already taken the Tab, focus is not moved to "Translate", and where the button cannot take focus the Tab is not suppressed

#### Scenario: web-translate/R4-S13 A word selected again after a collapsed selection offers the button
- **GIVEN** an open panel for a word whose browser selection collapsed at the press
- **WHEN** the reader presses Escape, and in a second run the close button, and then selects the same word again, as a double click does, before the selection left after Escape or close has rested (within the settle delay, with no settled change between)
- **THEN** "Translate" is shown again for it
