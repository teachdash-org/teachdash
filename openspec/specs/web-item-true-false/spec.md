# web-item-true-false Specification

## Purpose
The True or false item (type `true-false`) in the web client: the teacher's statements editor, where
1 to 25 statements with a text and a correct answer (True, False and, with "Allow “not stated”" on,
Not stated) are typed, moved and removed, the check before Save and the backend 400 shown at the row
of its path, the interactive view where a student picks one answer per statement, in the item
preview, the lesson preview and the student lesson page, and the result, marked in place at each
statement on the student lesson page and as rows on the teacher's page.

## Requirements

### Requirement: R1 The True or false type, its draft and its row

The client SHALL register the item type `true-false` ("True or false", short name "T / F") as the eighth registry entry, in the picker group "Questions" after Multiple choice. A new item opens as a draft (`initialPayload` is `null`, `draftPayload` is one statement answered True with "Allow “not stated”" off) and the first Save creates it. `project` gives the student's shape and `outlineText` the first line of the first statement.

#### Scenario: web-item-true-false/R1-S1 The true-false entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the entry of the code `true-false` is read and its functions are called with the content language `"en"` and again with `"ru"`
- **THEN** it is the eighth entry of the registry (index 7), after Theory, gap fill, the list choice, Matching, Multiple choice (web-item-test R1), Number answer (web-item-numeric R1) and Written answer (web-item-free-text R1, the seventh entry, which stays so), and the picker lists it second in the group "Questions", after Multiple choice and before Number answer, because the picker takes its order from the catalogue; its names are the keys `items.types.trueFalse.short`, `.full` and `.description` of the catalogue ("T / F", "True or false", "Statements the student marks true or false."; «Верно?», «Верно или неверно», «Утверждения, которые ученик отмечает верными или неверными.»), and its icon is `tTrueFalse`
- **AND** `initialPayload("en")` and `initialPayload("ru")` return `null`, and `draftPayload("en")` and `draftPayload("ru")` return `{"allowNotStated": false, "statements": [{"text": "", "answer": "true"}]}`, a new object on each call, whatever the content language is
- **AND** the entry has an `AnswerResult` (web-item-true-false R6) and a `check` (R5) and no `answerBody`: the student's answer is sent as the default body `{answer: value}`

#### Scenario: web-item-true-false/R1-S2 `project` gives the student's shape in the stored order and never the answer
- **GIVEN** the `true-false` entry (a unit test) and the payload of the three statements of R2-S1 with their answers and `allowNotStated` true, and the payloads: a statement with a blank (whitespace-only) text between two good ones; a statement whose text is a no-break space alone; two statements with the same text; `allowNotStated` absent, `null`, `"yes"` and `false`; `null`; `{"statements": "x"}`; statements holding a `null`, a number, an array and a statement with a non-string text
- **WHEN** `project` is called with each, twice with the first
- **THEN** the first result is an object with the keys `allowNotStated` and `statements` only: `allowNotStated` the boolean `true`, and `statements` an array of `{"text"}` in the stored order, the same in both calls, never shuffled or rotated, with no `answer` anywhere in its JSON
- **AND** a statement with a blank or non-string text and every element that is not an object are left out, a no-break space alone is kept (it is not blank, as `items/isBlank.ts` reads it), and two statements with the same text are both kept as typed
- **AND** `allowNotStated` is `true` only when the payload holds the boolean `true`, so absent, `null`, `"yes"` and `false` give `false`; `null`, a non-array `statements` and a payload with nothing left give `{"allowNotStated": false, "statements": []}` without throwing

#### Scenario: web-item-true-false/R1-S3 `outlineText` gives the first line of the first statement and never throws
- **GIVEN** the `true-false` entry (a unit test), and the payloads: the statements "Water boils at 100 degrees Celsius at sea level." and "The Earth is flat."; a first statement with a blank text and a second with "Pick"; a first statement whose text is "line one", a newline and "line two"; a first statement whose text is a newline, a newline and "late line"; `{"statements": []}`; `null`; `{"statements": "x"}`; `{"statements": [null, {"text": "go", "answer": "true"}]}`; `{"statements": [{"text": 5}]}`
- **WHEN** `outlineText` is called with each
- **THEN** the results are "Water boils at 100 degrees Celsius at sea level.", "" (the first statement is blank, so nothing, with no look at the later ones), "line one", "late line" (the first non-blank line, `firstLine` of `items/text.ts`), "", "", "", "go" (a `null` statement is skipped) and "" (a non-string text counts as blank)
- **AND** the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-item-true-false/R1-S4 The row shows the icon, the short name and the statement, wrapped, and the picker the new entry
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a true-false item whose first statement is "Water boils at 100 degrees Celsius at sea level, which is why mountaineers need more time to cook rice high in the mountains.", at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the first statement «Вода кипит при ста градусах Цельсия на уровне моря, поэтому в горах рис варится дольше, чем в долине.» (a browser test against the real backend); and, in a stubbed component run (a stubbed `GET`: states the backend refuses to store), a third true-false item whose first statement is blank, a fourth whose payload is corrupt (`{"statements": 5}`), and four items whose first statements are `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`
- **WHEN** the teacher opens the lesson page, and chooses the true-false row, and in a further step opens the picker
- **THEN** the row has the muted icon `tTrueFalse` and the short name "T / F" (Russian «Верно?») in the type column, which fits `--type-label-width` without breaking the word (web-content-items R13-S1), and the whole first line of the first statement wrapped on as many lines as it needs, never clamped; in the stubbed run the rows of the blank and of the corrupt item show the short name alone
- **AND** in the stubbed run the outline rows of the four literal items show the text as the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`, with no `b`, `strong`, `a` or formula element made from them: the outline row and the View legend (R4-S1) are the places where a statement's text is shown, and both show it literally
- **AND** the accessible name of the row is "T / F, " followed by the whole text of the row, the selected row is marked as the other rows are, the editor heading of the item is "True or false" («Верно или неверно»), and the page has no horizontal scroll at 360 CSS px
- **AND** the picker shows the group "Questions" («Вопросы») with the entries "Multiple choice", "True or false" (600, with the muted line "Statements the student marks true or false.", Russian «Утверждения, которые ученик отмечает верными или неверными.»), "Number answer" and "Written answer", before the group "Order and match" (web-content-items R2-S2), and the entry has its icon `tTrueFalse`

#### Scenario: web-item-true-false/R1-S5 A pick of "True or false" opens the draft and the first Save creates the item, against the real backend
- **GIVEN** the real backend, a teacher with a course whose target language is `en`, a lesson with a part holding no item, and the picker open, at 1280 CSS px (`desktop-chromium`) and in a second and a third run at 360 CSS px (`phone-chrome` and `phone-safari`)
- **WHEN** the teacher activates the entry "True or false", types "Water boils at 100 degrees Celsius at sea level." into the statement, and presses "Save" once
- **THEN** after the pick no request of any kind has been sent, the editor shows one statement with its text empty and the radio "True" checked, "Allow “not stated”" unchecked, the counter "Statements: 1 of 25", "Up", "Down" and "Remove statement" natively `disabled`, and the muted preview line "Appears here after you save the item." stands in place of the box (web-content-items R15-S1, R15-S2)
- **AND** at 1280 CSS px the part holds one row "T / F, Not saved yet" with `?item=new`; at 360 CSS px no draft row is shown, since the outline is not shown (R15-S3), and `?item=new` is in the address
- **AND** after "Save" exactly one `POST` is sent with the body `{"type": "true-false", "payload": {"allowNotStated": false, "statements": [{"text": "Water boils at 100 degrees Celsius at sea level.", "answer": "true"}]}}` and no `title` key (R16-S1)
- **AND** the answer 201 gives the new id in the address, the note "Saved", the preview box with the View, and focus on the editor heading (R16-S2); at 1280 CSS px the part holds exactly one row "T / F, Water boils at 100 degrees Celsius at sea level." with the new id, and at 360 CSS px the editor view stays (R16-S3), and after the title bar's back button the outline shows that one row

#### Scenario: web-item-true-false/R1-S6 Discarding an edited true-false draft sends nothing, against the real backend
- **GIVEN** the draft of R1-S5 open and edited with text in the statement, at 1280 CSS px and in two runs at 360 CSS px
- **WHEN** the teacher presses "Discard", and then "Discard changes"
- **THEN** "Discard changes?" is asked first (web-content-items R17-S2), and after "Discard changes" focus is on the part's "Add item" and the part holds no item: at 1280 CSS px the draft row is gone, at 360 CSS px the outline is shown (R17-S7) with no draft row
- **AND** no `POST` and no other request of the item was sent during the run

### Requirement: R2 The statements editor: rows, add, remove, reorder

The `Editor` SHALL list 1 to 25 statements as stacked rows of a text area (up to 500 characters), a "Correct answer" group of native radios "True" and "False", and "Up", "Down" and "Remove statement". It emits `{allowNotStated, statements}` on each change, never on mount, with the texts as typed and a missing answer as `""`. "Add statement" appends a row answered True. "Remove statement" always asks first. Focus always goes to a named control.

#### Scenario: web-item-true-false/R2-S1 The editor is a labelled group of statement rows with named controls
- **GIVEN** a selected true-false item with `allowNotStated` true and the statements "London is the capital of France." (`false`), "Water boils at 100 degrees Celsius at sea level." (`true`) and "The guide speaks Italian." (`not-stated`), UI language `en`, and in a second run a Russian course and the UI language `ru` with «Москва — столица России.» (`true`), «Ёлка и елка — одно и то же слово.» (`false`) and «Гид говорит по-итальянски.» (`not-stated`) (a component test)
- **WHEN** the editor is shown
- **THEN** below the Title field there is a group named "Statements" («Утверждения») with a muted `--text-small` hint above the setting and the rows that reads "Add 1 to 25 statements and choose the correct answer for each. A statement is up to 500 characters." (Russian «Добавьте от 1 до 25 утверждений и выберите верный ответ для каждого. Длина утверждения до 500 символов.»), and the group is described by the hint
- **AND** under the hint stands the checkbox "Allow “not stated”" (R3-S1), then the statements as the items of one ordered list in the stored order, each `<li>` holding one inner element with `role="group"` (the `<li>` keeps its list-item role) named by its level-3 heading "Statement 1" («Утверждение 1»), "Statement 2" (the editor's item title is level 2), with no card and no indent
- **AND** each statement holds a text area named "Statement 1, text" («Утверждение 1, текст») with the stored text, two rows, resizable vertically, carrying the content language as `lang`, with no `maxlength`, whose label is visually hidden; the muted word buttons "Up", "Down" and "Remove statement" named "Up: Statement 1", "Down: Statement 1" and "Remove statement 1" (Russian «Вверх: Утверждение 1», «Вниз: Утверждение 1», «Удалить утверждение 1»); and a `<fieldset>` whose visible `<legend>` reads "Correct answer" («Верный ответ») in `--text-small`, weight 600 and muted colour, and whose accessible name is built by `aria-labelledby` from the legend first and the row's heading second: "Correct answer, Statement 1" («Верный ответ, Утверждение 1»), so the visible text comes first in the name
- **AND** the fieldset holds the native radios "True", "False" and, while the checkbox is checked, "Not stated" (Russian «Верно», «Неверно», «Не указано») in that order, each a label of `--row-action-size` holding the native input as one hit target (a click anywhere on it changes the answer), with the stored answer checked: "False", "True" and "Not stated" in the three statements
- **AND** under the last statement stand the quiet button "Add statement" («Добавить утверждение») with the `plus` icon and the counter "Statements: 3 of 25" («Утверждений: 3 из 25»); the Title field, the footer and the preview area are those of the Theory editor

#### Scenario: web-item-true-false/R2-S2 A row is stacked at every width and nothing touches or overflows
- **GIVEN** a true-false item with "Allow “not stated”" checked and two statements, one holding a word of 100 letters with no space, UI language `en`, and in further runs `ru`, at 360 CSS px (form column 336; the phone projects set the viewport and a touch pointer, `--row-action-size` 2.75rem), and on `desktop-chromium` (a fine pointer, 2rem) at 1280 (tree shown, form column 551), 1440 (tree shown, 640), 1600 (tree shown, 419.5) and 1920 (tree shown, 579.5) CSS px (a browser test); for information, the three radios "True", "False" and "Not stated" with their gap of `--space-inline` measured 281.9 CSS px wide in `en` and 335.3 in `ru` with a fine pointer, and 317.9 and 371.3 with a touch pointer
- **WHEN** the editor is shown
- **THEN** in every run a statement is one stacked block with no container query and no width media query for it: the head, then the text area as wide as the form column, `--space-group` under it the fieldset "Correct answer" as wide as the column, and in it the legend and the radios; the left edges of the text area, the legend and the first radio's label are the same, and the native radio's own left edge stands inside that edge by `(--row-action-size - --icon-size) / 2` (the label padding, measured against the legend's left edge), the intended inset of every `Choice`, as for the checkbox under the hint
- **AND** the radios stand in one wrapping row with `--space-inline` between them on a line and between lines; in every run the row is one line exactly when the sum of the three label widths plus two gaps is at most the fieldset's content width, both read from the DOM in the run, and when it wraps the third radio stands below the first and no radio touches another radio or the text area
- **AND** in `ru` at 360 CSS px on the phone projects (a touch pointer: 371.3 against 336, 35.3 over) the row is two lines, a fixed assertion since the margin is large; no other one-line or two-line outcome is asserted by a number (in `en` at 360 and in `ru` at 1280 to 1920 the rule above is what is read), since widths move with the font
- **AND** the head (heading and three word buttons) wraps under the heading when it does not fit, statements are separated by a `--color-divider` top edge with `--space-section` of padding, the 100-letter word wraps inside the text area (no horizontal scroll of the page at 360 CSS px), and the focus ring of each radio (2px with the offset of 2px) is complete and stays inside its own label or in the gap, never touching a neighbour
- **AND** the buttons "Up", "Down" and "Remove statement" are at least `--control-height` high for a touch pointer, are `--space-button-gap` apart across (`--space-inline` between wrapped lines), never touch the text area, and the native radio boxes are inset like text

#### Scenario: web-item-true-false/R2-S3 The counter follows the list, and the limits are native disabled controls
- **GIVEN** the editor of R2-S1 over an item with one statement, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the editor is shown (state A), then "Add statement" is pressed until 25 statements stand (state B), and then "Remove statement" is pressed once and confirmed in its dialog (state C)
- **THEN** in state A the counter reads "Statements: 1 of 25", "Remove statement" is natively `disabled`, and "Up" and "Down" are `disabled` (one statement)
- **AND** in state B "Add statement" is natively `disabled` with the disabled opacity, the counter reads "Statements: 25 of 25" (Russian «Утверждений: 25 из 25») in the same look as before, "Up" of the first statement and "Down" of the last are `disabled` at every moment, and no key adds a statement over 25 since the control is disabled
- **AND** in state C "Add statement" is enabled again and the counter reads "Statements: 24 of 25"; a disabled control shows no tooltip, and the counter is in tabular figures, is no live region and has no `role`, so nothing is announced when it changes

#### Scenario: web-item-true-false/R2-S4 Typing emits the statements as typed, mounting emits nothing
- **GIVEN** the editor of R2-S1 over a saved item with no unsaved changes, and in a second run over the stored payload `{"statements": [{"text": "a", "answer": "true"}]}` with no `allowNotStated` key and in a third with `"allowNotStated": null` (a component test)
- **WHEN** it mounts, then the teacher types "s" at the end of the text of statement 1 and deletes it again, then replaces that text with `go ` (a trailing space), types a line break and a second line into it, and picks "False" for statement 2
- **THEN** the mount calls no `onChange` and the note reads "Saved" with "Discard" disabled; each typed or deleted character calls `onChange` once with `{"allowNotStated": true, "statements": [{"text", "answer"}, ...]}` holding every statement in order, `allowNotStated` always a boolean, so after the first "s" the note reads "Unsaved changes", and after the deletion the payload equals the saved one, the note reads "Saved" and "Discard" is disabled again
- **AND** the texts are stored as typed: `go ` with its space and the line break kept, the same text in two statements allowed to be typed (R3-S9 marks it at Save), with nothing trimmed, case-folded or normalised, and no statement is dropped or reordered by typing
- **AND** in the second and third runs the first emission has `"allowNotStated": false` (a missing, `null` or non-boolean value counts as `false`)

#### Scenario: web-item-true-false/R2-S5 An answer is a native radio, one group per row, and the keys are the browser's
- **GIVEN** the editor of R2-S1 over the item of R2-S1 (a component test) and, for the keys, a browser test on Linux Chromium at 1280 CSS px on `desktop-chromium` (the key run is skipped with `test.skip` on `phone-chrome` and `phone-safari` and on any WebKit run, where Tab and Shift+Tab into a radio group differ from Chromium's) over an item with three statements the first of which has no answer checked
- **WHEN** the teacher picks "True" for statement 1 (which had "False"), and in the browser test presses Tab from the text area of statement 1, then ArrowDown, then ArrowRight inside the group, then Tab, and in a further run Shift+Tab into a group with no radio checked
- **THEN** after the pick "True" is checked and "False" is not (a radio moves the answer), `onChange` is called once with `answer` `"true"` for statement 1 and the other statements unchanged, and the radios of one statement have one `name` that is not the name of the radios of any other statement of this Editor or of another Editor on the page
- **AND** in the browser each group is one Tab stop (the checked radio, or the first radio when none is checked), ArrowDown and ArrowRight move the checked answer to the next radio and change it once, ArrowLeft and ArrowUp move it back, Space checks a focused radio that is not checked, and Tab leaves the group to the next control, as native radios do, with no key handler of the page
- **AND** entering a group with none checked by Tab lands on its first radio ("True"), and by Shift+Tab from below also on its first radio (Linux Chromium)

#### Scenario: web-item-true-false/R2-S6 A stored answer outside the set reads as no answer and is never invented
- **GIVEN** a true-false item whose stored payload (a stubbed `GET`, a state the editor's own controls never produce) has the statements with `answer` `"maybe"`, `"True"` (a capital), missing, `null`, a number and `"not-stated"` while `allowNotStated` is not true, UI language `en`, and a seventh statement `"not-stated"` in a run with `"allowNotStated": true` (a component test)
- **WHEN** the editor is shown, and then "Save" is pressed after an unsaved change in the Title field
- **THEN** in the statements with such an answer no radio is checked and no message is shown at mount (messages arrive only through the check or a 400), `onChange` is not called by the mount, and with `allowNotStated` true the seventh statement shows "Not stated" checked
- **AND** the first emission after a typed change holds `"answer": ""` for each of those statements (never `null` and never the stored value) and the stored `"not-stated"` stays only where "Not stated" is shown
- **AND** "Save" sends no request, and the check returns `payload.statements[i].answer` `["REQUIRED"]` for each of them (R3-S8)

#### Scenario: web-item-true-false/R2-S7 "Add statement" appends a row answered True and puts focus on its text area
- **GIVEN** the editor of R2-S1 over a saved item with two statements at 1280 CSS px, and in a second run at 360 CSS px with the page scrolled to the end (a component test and a browser test)
- **WHEN** the teacher presses "Add statement"
- **THEN** a third statement is appended last with the heading "Statement 3", an empty text area named "Statement 3, text", the radio "True" checked and "False" not, `onChange` is called once with the payload plus `{"text": "", "answer": "true"}`, the counter reads "Statements: 3 of 25", and focus is on the new statement's text area, not on `<body>`
- **AND** no message and no `aria-invalid` is shown on the new row, nothing is announced, and no request is sent
- **AND** in the second run the new row is scrolled into view and the focused text area is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-true-false/R2-S8 "Remove statement" asks first, and each way out of the dialog puts focus on a named control
- **GIVEN** the editor of R2-S1 over a saved item with the statements A, B, C and D, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Remove statement 2" (B)
- **THEN** the app's confirmation dialog opens, as the item Delete dialog does (`design-code.md#Buttons, icons and tooltips/Button roles`: "Both always open a confirmation dialog ... A delete that acts at once is never muted."): a modal dialog named "Remove statement 2?" («Удалить утверждение 2?»), the text "Statement 2 and its answer are removed from the editor. The item changes when you save." («Утверждение 2 и его ответ удаляются из редактора. Задание изменится, когда вы сохраните.»; the Russian is a draft no Russian speaker has read), its buttons in this order, "Keep statement" («Оставить утверждение») first, focused and secondary, then the danger "Remove statement" («Удалить утверждение»), and the dialog's own close button; nothing is removed, `onChange` is not called and no request is sent while it is open
- **AND** "Keep statement" closes the dialog with the statement and its texts and answer unchanged and puts focus back on the "Remove statement 2" button that opened it
- **AND** Escape closes the dialog in the same way, with the same focus on the "Remove statement 2" button
- **AND** the dialog's close button closes it in the same way, with the same focus on the "Remove statement 2" button
- **AND** "Remove statement" is a muted word button in the row at every width (the danger look is the dialog's confirm button only), and focus is never on `<body>`

#### Scenario: web-item-true-false/R2-S9 A confirmed removal puts focus on the text area that took its place, per case
- **GIVEN** the editor of R2-S1 over a saved item with the statements A, B, C and D, each case on a fresh copy, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Remove statement 1" and "Remove statement" in the dialog (the first statement), in another case "Remove statement 2" and the confirm (a middle statement), in another case "Remove statement 4" and the confirm (the last statement), and in a last case removes statements until one stands
- **THEN** after removing the first, `onChange` is called once with B, C and D and focus is on the text area "Statement 1, text" holding B's text (the statement that took its place)
- **AND** after removing a middle one (B) `onChange` is called once with A, C and D and focus is on "Statement 2, text" holding C's text
- **AND** after removing the last one (D) focus is on "Statement 3, text" holding C's text (the statement before it)
- **AND** the counter and the numbers in the names follow ("Statements: 3 of 25"), the removed statement's messages go with it and the other statements keep theirs (R3-S7); at one statement "Remove statement" is natively `disabled`, so a further press opens nothing, and the dialog never leaves the list empty

#### Scenario: web-item-true-false/R2-S10 "Up" and "Down" move a statement and focus follows it, per case
- **GIVEN** the editor of R2-S1 over a saved item with the statements A, B and C in that order, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Down: Statement 1", then "Down: Statement 2" (the same statement, now second), then "Up: Statement 3" (the same statement, now last), and in a further run on a fresh list presses "Up: Statement 3", then "Up: Statement 2"
- **THEN** after the first press the statements read B, A, C with `onChange` called once and focus on the moved statement's own "Down" (now named "Down: Statement 2"); "Up" of the first statement and "Down" of the last are natively `disabled` at every moment
- **AND** a move that brings the statement to the last position puts focus on its "Up" (after the second press, B, C, A: "Up: Statement 3")
- **AND** a move to the first position puts focus on its "Down" (in the further run after the second press, C, A, B: "Down: Statement 1"), never on the disabled button and never on `<body>`, as web-content-items R3-S8 and R3-S9 say for items; any other move leaves focus on the same button of the moved statement
- **AND** the texts, the answers and the messages of R3-S7 move with their statement, the headings and names renumber by position, the radios of a moved statement keep their group, and no request is sent

#### Scenario: web-item-true-false/R2-S11 The rows are rewritten from the payload only when it no longer matches
- **GIVEN** the editor of R2-S1 over a saved item in which the teacher has typed "s" at the end of a text with the caret in the middle, and a component test over a stubbed save
- **WHEN** the teacher types another character, then a Save succeeds with the answer's payload equal to what was sent, then in a second run presses "Discard" and confirms "Discard changes", and in a third run the draft is reset by "Load saved version" (web-content-items R8-S17)
- **THEN** while typing and after the Save the texts, the caret, the checked radios and the focus stay as typed in the same control (the statements keep their own identity), and a payload that lacks `allowNotStated` or holds `answer` values read as `""` counts as the rows it was read as when it is compared with them
- **AND** after "Discard changes" or "Load saved version" the rows show the saved payload, and the messages, the status line and the answers of an earlier unsaved edit are gone

### Requirement: R3 "Allow “not stated”", the check before Save and the messages of a 400

The checkbox "Allow “not stated”" SHALL add the answer "Not stated"; switching it off clears the answer of every statement set to it, marks each at once with "Choose an answer.", says the count once and moves no focus. Save SHALL be stopped before any request by a blank text, a repeated text or a missing answer, all reported at once; one mapper puts the check's errors and a backend 400 under the control of their path.

#### Scenario: web-item-true-false/R3-S1 The checkbox adds the answer "Not stated" to every row
- **GIVEN** the editor of R2-S1 over an item with `allowNotStated` false and two statements answered True and False, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the editor is shown, then the teacher checks "Allow “not stated”", then picks "Not stated" for statement 2
- **THEN** above the rows and under the group's hint stands the labelled checkbox "Allow “not stated”" (Russian «Разрешить ответ «не указано»»), a native `<input type="checkbox">` in a label of `--row-action-size` as one hit target (the same `Choice` as "Several answers are correct" of web-item-test), unchecked, with the muted hint "Adds the answer “Not stated” to every statement." («Добавляет ответ «Не указано» к каждому утверждению.») as its `aria-describedby`
- **AND** after it is checked every statement's group gains the radio "Not stated" as the last one, unchecked, `onChange` is called once with `"allowNotStated": true` and the answers as they were, and focus stays on the checkbox
- **AND** after the pick `onChange` is called once with `answer` `"not-stated"` for statement 2; a checkbox that is `true` in the stored payload is shown checked, and the checkbox sends no request and opens no dialog

#### Scenario: web-item-true-false/R3-S2 Switching it off with no statement set to "Not stated" changes nothing but the radios
- **GIVEN** the editor of R2-S1 over an item with `allowNotStated` true and three statements answered True, False and True, and a status line that has said nothing, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher unchecks "Allow “not stated”"
- **THEN** every group loses its "Not stated" radio, `onChange` is called once with `"allowNotStated": false` and the three answers unchanged, and focus stays on the checkbox
- **AND** no message is shown under any row, no control carries `aria-invalid`, the Editor's visually hidden status keeps its empty text (nothing is announced), no dialog opens and no request is sent

#### Scenario: web-item-true-false/R3-S3 Switching it off with one statement set to "Not stated" marks that row at once and says it once
- **GIVEN** the editor of R2-S1 over an item with `allowNotStated` true and the statements A (`true`), B (`not-stated`) and C (`false`), UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher unchecks "Allow “not stated”" (no Save before)
- **THEN** `onChange` is called once with `"allowNotStated": false`, `answer` `""` for B and A and C unchanged, no radio of B is checked, and under B's radios stands the message "Choose an answer." («Выберите ответ.») with the alert icon and no `role="alert"`, at once and with no Save pressed
- **AND** the first radio of B carries `aria-invalid="true"` and every radio of B carries `aria-describedby` naming that message, the other radios of B carry no `aria-invalid`, the fieldset carries neither, and no control of A or C is marked
- **AND** the Editor's visually hidden polite status (`role="status"`, always rendered) reads "1 statement needs an answer." (Russian «1 утверждению нужен ответ.»), once, with the number formatted by `Intl.NumberFormat`
- **AND** focus stays on the checkbox (it does not move to the row and is not on `<body>`), no dialog is opened, no confirmation is asked, no banner is shown and no request is sent; the note reads "Unsaved changes"

#### Scenario: web-item-true-false/R3-S4 Switching it off with several statements set to "Not stated" marks each and says the count
- **GIVEN** the editor of R2-S1 over an item with `allowNotStated` true and four statements answered `not-stated`, `true`, `not-stated` and `not-stated`, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher unchecks "Allow “not stated”"
- **THEN** `onChange` is called once with `answer` `""` for statements 1, 3 and 4 and `"true"` for statement 2, the three rows show "Choose an answer." under their radios (each marked as in R3-S3) and statement 2 shows nothing
- **AND** the status reads "3 statements need an answer." (Russian «3 утверждениям нужен ответ.»; the plural forms of the noun by the language's rules: «1 утверждению», «2 утверждениям», «5 утверждениям»), written once and not once per row, and focus stays on the checkbox

#### Scenario: web-item-true-false/R3-S5 A text equal to the current status is announced again, and a status that was emptied says its line plain
- **GIVEN** the editor of R2-S1 over an item with `allowNotStated` true and four statements A and B answered `not-stated` and C and D answered `true`, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher unchecks "Allow “not stated”" (A and B are noted, the status reads "2 statements need an answer."), checks it again, picks "Not stated" for C and D, unchecks it a second time (C and D are noted too, A and B still are), then checks it, picks "Not stated" for C and D and unchecks it a third time
- **THEN** the second time the new text "2 statements need an answer." equals the current one, so it is written with one no-break space (U+00A0) after it, the region's text changes and a screen reader says it again; the third time it equals the current text again and is written plain (the node text differs from the one before each time), as the free-text and test editors announce a repeat
- **AND** the trailing no-break space is used only when the new text equals the current text: when the count differs from the one before, the plain text of the new count is written, and the status is emptied on "Discard changes", on "Load saved version" and on another item
- **AND** after the third switch-off C and D show "Choose an answer." and their first radios are marked (each pick had put the row in the dismissed set, and making the note removed it), as A and B do
- **AND** focus is on the checkbox after each switch

#### Scenario: web-item-true-false/R3-S6 Switching it on again restores nothing and announces nothing
- **GIVEN** the state after R3-S4 (three statements with no answer and their messages, `allowNotStated` false), UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Allow “not stated”" again
- **THEN** every group gains the radio "Not stated" as its last radio, unchecked everywhere (the three statements keep `answer` `""` and are not restored to `"not-stated"`), `onChange` is called once with `"allowNotStated": true` and the answers as they were, and focus stays on the checkbox
- **AND** the three messages and marks stay under their rows (they go when the row is answered, R3-S7), the status node keeps its text (its last note is not gone, R3-S18) and is not written, so nothing is announced beyond the checkbox's own state, and no dialog opens and no request is sent

#### Scenario: web-item-true-false/R3-S7 A row's answer message goes when the row is answered, the other messages stay until the next Save
- **GIVEN** a true-false item with unsaved changes and the statements A (text blank, answered True), B (a text, no answer) and C (a text, no answer), and the Save pressed once (the check returns `payload.statements[0].text` `["REQUIRED"]`, `payload.statements[1].answer` `["REQUIRED"]` and `payload.statements[2].answer` `["REQUIRED"]`), UI language `en` (a component test); and in a further run an item with `allowNotStated` true whose statement D is `not-stated`, which the teacher unchecks the checkbox for (D shows the note "Choose an answer.") and then presses "Save" (the check returns `payload.statements[3].answer` `["REQUIRED"]`: D's note and the check message share the one slot of the row)
- **WHEN** the teacher picks "True" for B, then types "x" into A's text area, then presses "Down: Statement 1", then presses "Remove statement 3" and confirms, then presses "Add statement", and then presses "Save" again; and in the further run picks "True" for D
- **THEN** after the pick B's message "Choose an answer." and the mark of its first radio are gone at once (the Editor holds the row id as dismissed), C keeps its message, and A's message "Enter the statement." stays under its text area
- **AND** typing keeps A's message and mark (the list is built once when the errors arrive, from the snapshot of the Save press, and is not a live check); after "Down: Statement 1" A's message moves with A and the numbers in the names follow; the removal of C takes its message with it; the added statement has none
- **AND** in the further run the pick in D's row clears both its note and its check message at once, the slot is empty and no radio of D is marked
- **AND** when the next Save starts the Editor receives `errors` `{}`, so every message and mark is gone and the dismissed set is cleared before the check runs, and a message comes back only if the check or the backend finds an error again, even for a row that was answered since; an input with no message shown has no `aria-invalid`, and no message has `role="alert"` or is a live region

#### Scenario: web-item-true-false/R3-S8 Blank texts and missing answers stop the Save, with a message under each
- **GIVEN** the untouched draft of R1-S5 with its text blank (one statement answered True), UI language `en`, in a second run a saved item with unsaved changes whose statements are A (a text, no answer) and B (text `   `, spaces, answered False), in a third run the first draft with the UI language `ru`, in a fourth run an answered statement whose text is U+001F (the unit separator alone, a whitespace character of `Character.isWhitespace`), in a fifth run an answered statement whose text is a no-break space alone, and in a sixth run a stored statement answered `not-stated` while `allowNotStated` is not true (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH`, no `POST`), and the check returns in the first run `payload.statements[0].text` `["REQUIRED"]` only; in the second run `payload.statements[0].answer` `["REQUIRED"]` and `payload.statements[1].text` `["REQUIRED"]`; in the fourth run `payload.statements[0].text` `["REQUIRED"]`; in the fifth run nothing (a no-break space is not blank, as `items/isBlank.ts` and the backend read it) and one request is sent; in the sixth run `payload.statements[0].answer` `["REQUIRED"]`
- **AND** each marked text area has `aria-invalid="true"` with the danger border and is described by its message under it with the alert icon and no `role="alert"`: "Enter the statement." (Russian «Введите утверждение.»); a row with no answer has "Choose an answer." (Russian «Выберите ответ.») under its radios, and only the controls with a message are marked
- **AND** no footer banner is shown since as many controls are marked as there are payload keys (a row with no answer marks its first radio only, one mark for its one key), the typed texts and the checked radios stay, "Save" is enabled with its idle label and the note keeps its text ("Unsaved changes", for a draft "Not saved yet")
- **AND** Enter pressed in a statement's text area is a line break and submits nothing; Enter in the Title field submits the editor form through the same check (web-content-items R7-S12)

#### Scenario: web-item-true-false/R3-S9 A repeated text is marked at every later statement, and a value with its own error is not compared
- **GIVEN** a true-false item with unsaved changes (every statement answered), UI language `en` and in further runs `ru`, and one run for each of the text lists (a statement written by its text): (a) `[a, b, a]`; (b) `[a, a, a]`; (c) `[a, "", a]`; (d) `["", "", b]`; (e) two statements of 501 letters "a" (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent in (a) to (d) and the check returns `payload.statements[2].text` `["INVALID_FORMAT"]` for (a), `statements[1].text` and `statements[2].text` for (b), `statements[1].text` `["REQUIRED"]` and `statements[2].text` `["INVALID_FORMAT"]` for (c), and `statements[0].text` and `statements[1].text` each `["REQUIRED"]` and no `INVALID_FORMAT` for (d)
- **AND** in (e) the check finds nothing (an over-long text counts as one with an own error for this rule only, so the client never reports a repeat where the backend says `TOO_LONG`) and one request is sent
- **AND** the message is "This statement repeats an earlier one. Each statement must differ." (Russian «Это утверждение уже есть выше. Утверждения не должны повторяться.»), under each later statement of the repeat only, never under the earliest

#### Scenario: web-item-true-false/R3-S10 Only an exact repeat is a repeat
- **GIVEN** a true-false item with unsaved changes (every statement answered), UI language `en`, and one run for each of the text lists: (a) `[Go, go, " go", "go "]`; (b) `[ёлка, елка, Ёлка]`; (c) the "e" followed by U+0301 and the composed "é" (U+00E9); (d) `[U+00A0, a]`; (e) `[U+2007, U+FEFF, U+202F]` (a figure space, a byte-order mark and a narrow no-break space, each alone as a statement) (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in every run the check finds nothing, since the comparison is exact and made on the text as typed (no trim, no case fold, no normalisation, "ё" and "е" different, as the backend's exact match), and the blank test is that of `String.isBlank`, so U+00A0, U+2007, U+202F and U+FEFF alone are not blank
- **AND** one `PATCH` is sent with the texts exactly as typed, the answer 200 gives the note "Saved", and no message is shown

#### Scenario: web-item-true-false/R3-S11 Everything the check finds is shown at once, and focus goes once to the first marked control, per case
- **GIVEN** a true-false item with unsaved changes and the statements: 1 with a blank text and no answer; 2 with the text "x" and no answer; 3 with the text "x" (a repeat of 2) and the answer True; UI language `en`, in a second run `ru` (a component test), and in further runs the single faults alone: only statement 2 with no answer; only statement 3 repeating
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, and the check returns in one pass `payload.statements[0].text` `["REQUIRED"]`, `payload.statements[0].answer` `["REQUIRED"]`, `payload.statements[1].answer` `["REQUIRED"]` and `payload.statements[2].text` `["INVALID_FORMAT"]`, where the backend would answer in stages
- **AND** every message stands under its own control at the same time, and focus goes once to the first marked control in document order: the text area of statement 1 (a row's text area comes before its radios)
- **AND** in the run with only statement 2 unanswered focus is on the first radio of statement 2's group ("True"), the one radio of the row carrying `aria-invalid="true"`, and the message is read as that radio's description together with the group name "Correct answer, Statement 2" («Верный ответ, Утверждение 2»)
- **AND** in the run with only statement 3 repeating focus is on statement 3's text area
- **AND** the message under a radio group is `aria-describedby` of every radio of the row and of nothing else, `aria-invalid` stands on the first radio of the row only, no error summary takes focus, and no footer banner is shown (as many controls are marked as there are keys: four marks for the four keys in the first run)

#### Scenario: web-item-true-false/R3-S12 A backend 400 is mapped to the control of its path and a message
- **GIVEN** a true-false item with three statements and unsaved changes, a component test with the `PATCH` answered by a stubbed 400 `VALIDATION_FAILED` with one error in turn (a state the client's own check never lets through, except where R3-S15 says it comes from the real backend), UI language `en`, and each again in `ru`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered with one error of those named below, one run for each
- **THEN** `payload.statements[1].text` `REQUIRED` shows "Enter the statement." under the text area of statement 2, `.text` `TOO_LONG` shows "The statement is longer than 500 characters. Shorten it." (Russian «Утверждение длиннее 500 символов. Сократите его.»), and `.text` `INVALID_FORMAT` shows the repeat message of R3-S9
- **AND** `payload.statements[1].answer` `REQUIRED` shows "Choose an answer." and `INVALID_FORMAT` (a value outside the set, or "not stated" while it is not allowed) shows "Choose one of the available answers." (Russian «Выберите один из доступных ответов.») under the radios of statement 2, with `aria-invalid` on the first radio of the row and `aria-describedby` on each
- **AND** `payload.statements` `REQUIRED` and `TOO_SHORT` show "Add at least 1 statement." (Russian «Добавьте не меньше 1 утверждения.») and `TOO_LONG` shows "Use at most 25 statements." (Russian «Допускается не больше 25 утверждений.») under the "Add statement" row; a list-level message marks no control, so the footer banner "Some of the entered values are not valid." with `role="alert"` is added (web-content-items R7-S13)
- **AND** `payload.statements[1]` `REQUIRED` (a null statement) and `INVALID_TYPE`, and `payload.statements[1].text` `INVALID_TYPE`, show the generic message `fieldErrors.<code>` (the text of the bundle key, read through the key and not hard-coded) under the text area of statement 2, `payload.statements[1].answer` `INVALID_TYPE` shows it under that statement's radios and `payload.statements` `INVALID_TYPE` under the "Add statement" row; a code with no message of its own at a known path always falls back to `fieldErrors.<code>`
- **AND** in every run the typed texts and the checked radios stay, the statement of the key is found from the payload the Editor snapshotted when the check ran at the Save press, and the control of the message is marked and, when it is the first marked one, focused

#### Scenario: web-item-true-false/R3-S13 The check and a 400 read the same, and an error the Editor cannot place falls back to the banner
- **GIVEN** the Editor of R2-S1 over statements with the texts `[a, a]` and unsaved changes, UI language `en` (a component test), and in the placement runs two valid statements and the `PATCH` answered (a stubbed response) 400 `VALIDATION_FAILED`
- **WHEN** the teacher presses "Save" and the check returns `payload.statements[1].text` `["INVALID_FORMAT"]`, and in a second run the Editor is given the same `errors` object through its prop as a stubbed 400 would deliver it; in the placement runs the answer is `[{"field": "payload.statements[9].text", "code": "REQUIRED"}]` (an index the sent payload does not have), `[{"field": "payload", "code": "UNKNOWN_FIELD"}]`, `[{"field": "payload.allowNotStated", "code": "INVALID_TYPE"}]`, `[{"field": "payload", "code": "INVALID_FORMAT"}]`, `[{"field": "payload.statements[0].text", "code": "REQUIRED"}, {"field": "payload.statements[0]", "code": "REQUIRED"}]` (two keys for one control), and `[{"field": "payload.statements[0].answer", "code": "INVALID_FORMAT"}, {"field": "payload.allowNotStated", "code": "INVALID_TYPE"}]` (a radio-group key and an unplaceable key)
- **THEN** the first two runs show the one message "This statement repeats an earlier one. Each statement must differ." under the text area of statement 2: the mapper reads only the `errors` prop and the snapshot, so the same keys and codes give the same messages
- **AND** in the first four placement runs the Editor shows no message for the key, no control is marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as web-content-items R7-S13 says
- **AND** in the two-keys-for-one-control run one control is marked for two keys and the banner is added beside its message (web-content-items R7-S14: fewer marked controls than keys), focus on that control
- **AND** in the last run the radio group of statement 1 shows "Choose one of the available answers." with `aria-invalid` on its first radio only (one mark for its one key) and `aria-describedby` on every radio, `payload.allowNotStated` marks no control, so two keys and one mark show the footer banner "Some of the entered values are not valid." (web-content-items R7-S14), which a mark on every radio would have hidden

#### Scenario: web-item-true-false/R3-S14 A 400 that arrives after a statement was moved or removed during the Save is mapped by the ids of the Save press
- **GIVEN** a true-false item with the statements A, B and C (valid, answered) and unsaved changes, UI language `en`, a component test whose `PATCH` is held until released (a stubbed answer)
- **WHEN** the teacher presses "Save" (the check passes and the `PATCH` is sent, held), then while it is in flight presses "Remove statement 2" (B) and confirms "Remove statement" in its dialog, and then presses "Down: Statement 1" (the statements now read C, A), and then the `PATCH` is answered 400 `VALIDATION_FAILED` with `payload.statements[0].text` `REQUIRED` and `payload.statements[1].answer` `REQUIRED`
- **THEN** the message "Enter the statement." stands under the text area of A, which now is the second statement: the key `payload.statements[0].text` is read against the snapshot of the Save press (A, B, C by their ids) and finds A by its id, so the moved statement keeps its message; that control is marked and focused
- **AND** the key `payload.statements[1].answer` belongs to B, which the teacher removed in flight: its message goes with the statement and nothing is shown for it, so one control is marked for two keys and the footer banner is shown beside the message (the count rule of web-content-items R7-S14)
- **AND** the typed texts and the moved and removed statements stay as the teacher left them, "Add statement", "Remove statement", "Up" and "Down" stay enabled while the `PATCH` is in flight, and no second request is sent

#### Scenario: web-item-true-false/R3-S15 A limit the client does not check comes back from the real backend
- **GIVEN** the real backend, the draft of R1-S5 open with an answered statement, UI language `en`, one run for each of two fillings: a statement of 501 letters "a"; a statement of 501 letters "я" (Cyrillic); each run on `desktop-chromium` (1280 CSS px), `phone-chrome` and `phone-safari` (360 CSS px)
- **WHEN** the teacher presses "Save"
- **THEN** the check finds no error (the client shows no length message and the field has no `maxlength`, so all 501 letters are in the field) and one `POST` is sent, and the answer 400 `VALIDATION_FAILED` gives `payload.statements[0].text` `TOO_LONG`
- **AND** the message "The statement is longer than 500 characters. Shorten it." shows under the text area, which is marked and focused, the typed text stays, and no footer banner is shown
- **AND** at 360 CSS px the page has no horizontal scroll, the message wraps inside its block, and the focused field is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-true-false/R3-S16 Twenty-five blank statements keep the footer reachable
- **GIVEN** a true-false draft brought to 25 statements by "Add statement" with every text blank, at 1280 CSS px and at 360 CSS px, against the real backend (the check stops the Save, so no request is made), UI language `en`
- **WHEN** the teacher presses "Save"
- **THEN** 25 messages "Enter the statement." stand under the 25 text areas, no banner is shown (25 keys, 25 marked controls), focus is on the text area of statement 1, and no request is sent
- **AND** the page has no horizontal scroll at 360 CSS px, and "Save" stays reachable: the sticky footer keeps its place and the focused field is not hidden under it or under the tab bar (WCAG 2.4.11)

#### Scenario: web-item-true-false/R3-S17 The `invalid` mark on a radio changes no existing control
- **GIVEN** the shared `ChoiceInput` and `Choice` with the new optional prop `invalid`, the existing unit tests of `ui/Choice`, the test editor (`items/test/Editor.test.tsx`) and the test View (`items/test/entry.test.tsx`, `Preview.test.tsx`, `StudentPage.test.tsx`), unchanged (a unit test and the existing tests)
- **WHEN** a radio is rendered with `invalid` true, with `invalid` false and with no `invalid` prop
- **THEN** with `invalid` true the input has `aria-invalid="true"`, and with `invalid` false or absent it has no `aria-invalid` attribute at all, so every existing caller renders the same DOM as before and the existing tests pass without an edit
- **AND** `aria-describedby` still comes from the existing `describedBy` prop, the box size, the accent and the label of `ui/Choice` are unchanged, and `invalid` has no visual style of its own (the row's message carries the look)

#### Scenario: web-item-true-false/R3-S18 The status is emptied silently when its last note is gone and when a Save check runs
- **GIVEN** the editor of R2-S1 over an item with `allowNotStated` true and the statements A and B answered `not-stated` and C answered `true`, whose Editor status read "2 statements need an answer." after "Allow “not stated”" was unchecked, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks the checkbox again, picks "True" for A, then picks "True" for B (the last reset note), and then unchecks the checkbox again after picking "Not stated" for C; and in a further run, with A and B still noted, presses "Save" after answering neither
- **THEN** after the pick for A the status keeps its text (B's note stays); after the pick for B, the last note, the status text is empty and nothing is announced by the emptying; in one more run with only A noted (B answered `true`), "Remove statement 1" is pressed and confirmed and the status is emptied silently the same way (the note goes with its row)
- **AND** the later switch-off writes "1 statement needs an answer." plain, with no trailing no-break space, since the current text was empty
- **AND** in the further run the Save check empties the status at once and silently, and the check's messages stand under A and B in the same slot as the notes, one message per row

### Requirement: R4 The interactive view and the preview

The `View` SHALL show each statement as a fieldset with the statement as its legend and native radios "True" and "False" (and "Not stated" when allowed) under it, in a wrapping row of option boxes, in the stored order, over its own state without `onAnswer`. Without `onAnswer` (the preview and the lesson preview page) it sends nothing and has no "Send" button; on the student page it is controlled and sent (R5, R6).

#### Scenario: web-item-true-false/R4-S1 The view shows a fieldset per statement with the legend and the option boxes
- **GIVEN** a true-false content `{"allowNotStated": true, "statements": [{"text": "London is the capital of France."}, {"text": "Water boils at 100 degrees Celsius at sea level."}, {"text": "The guide speaks Italian."}]}` (a component test of the `View`), UI language `en`, content language `en`; in a second run `allowNotStated` false; in a third run the UI language `ru` with «Москва — столица России.» and «Гид говорит по-итальянски.»; and in a fourth run the texts `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` as statements, and a statement of two lines
- **WHEN** the `View` is shown with no `answer`, `onAnswer`, `disabled` or `errors` prop
- **THEN** three fieldsets stand in the stored order, each with a `<legend>` that holds the statement text through the shared plain text component (in the content language as `lang`, line breaks kept, wrapping anywhere), and no statement number
- **AND** under each legend stand the labels "True", "False" and "Not stated" (Russian «Верно», «Неверно», «Не указано»), each a `<label>` holding a native `<input type="radio">` unchecked and the word, in a wrapping row; in the second run only "True" and "False"
- **AND** in the fourth run each text is shown literally: the text nodes hold the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`, and the markup has no `b`, `strong`, `a` or formula element made from them; the statement text is shown in two places, the View's legend and (through it) the preview, the lesson preview page and the student page, and the outline row (R1-S4), both literal, so a later change of the text rendering is made in those two places
- **AND** there is no hint line per statement, no live region, no `correct` or `answer` flag and no `data-*` attribute that tells a right answer in the DOM, and no key handler of the page

#### Scenario: web-item-true-false/R4-S2 One answer per statement, and the keys are the browser's
- **GIVEN** the `View` of R4-S1 with three statements and `allowNotStated` true, UI language `en`, in a component test and, for the keys, a browser test on Linux Chromium at 1280 CSS px on `desktop-chromium` (the key run is skipped with `test.skip` on `phone-chrome`, `phone-safari` and any WebKit run, as R2-S5), in `en` and in `ru`
- **WHEN** the teacher presses the box "False" of statement 1 (the text of the label, not the input), then "True" of statement 1, then "Not stated" of statement 3, and in the browser test tabs from the editor to the View, then presses ArrowDown inside a group, and Space
- **THEN** after "False" its radio is checked and the box shows the checked look, after "True" only "True" is checked, and the other statements are unchanged; a press on a box's text changes its native input once (the box is one hit target); no request is sent, no result, mark or check button is shown
- **AND** after the editor's controls the Tab goes through the View's fieldsets in order, each group being one stop (the checked radio, or the first when none is checked), ArrowDown moves the checked radio to the next one and changes it once, Space checks a focused unchecked radio, Enter and Escape do nothing of the page's (no dialog, no request, no submit, since the preview is outside the editor form), with no key handler of the page

#### Scenario: web-item-true-false/R4-S3 Radio groups never merge, in one View or between Views on a page
- **GIVEN** two items of the type `true-false` on one page (the lesson preview page), each with two statements, and the radio `name`s read from the DOM (a component test)
- **WHEN** the teacher picks "True" in statement 1 of the first item, then "False" in statement 1 of the second, then "False" in statement 2 of the first
- **THEN** each of the four radio groups has its own `name` (one `useId()` of its View instance plus the statement index), every pick stays checked in its own group, and no pick unchecks another group's radio
- **AND** the names carry no hint of a right answer, and a re-render does not change them

#### Scenario: web-item-true-false/R4-S4 The look of an option box: idle, hover, checked and focused
- **GIVEN** the `View` of R4-S1 in the preview at 1280 CSS px, with one radio checked and the others idle (a browser test with computed styles)
- **WHEN** the boxes are measured, one is hovered with a pointer and one input is focused with the keyboard
- **THEN** an idle box has the `--color-surface` fill, a `--border-width` `--color-control-border` border, the radius `--radius`, `--text-reading`, the text colour `--color-text`, a minimum height of `--control-height`, `--space-group` padding, `touch-action: manipulation`, and a native input inset like text and `--space-inline` from the word, with `accent-color` `--color-accent`, the look of the option rows of web-item-test R3-S5 with the width of its content
- **AND** a box whose input is checked (`:has(input:checked)`) has the `--color-accent-subtle` fill and a `--border-width-strong` `--color-accent` border with the padding reduced by one border width (the text does not move), and no 3px bar; the native mark shows the state too, so colour is never the only cue
- **AND** under a pointer the border of an idle box is `--color-text-muted` (only under `@media (hover: hover)`), a hovered checked box keeps its accent edge, the keyboard focus ring on the input (2px with the offset of 2px) is complete, lies inside its box and never touches the box's edge or a neighbouring box, and the changes of fill and border colour are not animated under `prefers-reduced-motion`

#### Scenario: web-item-true-false/R4-S5 The boxes are content-sized, wrap by a rule read from the DOM and never touch
- **GIVEN** a true-false item with `allowNotStated` true and three statements, one of 500 characters with line breaks and one holding a word of 100 letters with no space, in the preview box at 360 CSS px (box 312), and on `desktop-chromium` at 1280 (tree shown, box 527), 1440 (tree shown, 616), 1440 (tree hidden, 427.5), 1600 (tree shown, 395.5) and 1920 (tree shown, 555.5) CSS px, and on the lesson preview page at 1280 CSS px (a browser test), in `en` and in `ru`; for information, the three boxes with their gap of `--space-inline` measured 331.1 CSS px wide in `en` and 387.6 in `ru`
- **WHEN** the `View` is shown
- **THEN** in every run the boxes stand under the statement in a wrapping row, content-sized (not full width) and `--space-inline` apart in the row and between rows, the legend is `--space-group` above its row so it is closer to its own boxes than to the next statement's legend, and no container query and no side-by-side layout of the statement and the boxes exists
- **AND** in every run a row is one line exactly when the sum of its three box widths plus two gaps is at most the row's content width, both read from the DOM in the run; a wrapped row has the third box below the first, and no box touches the box beside it or above it
- **AND** in `ru` in the preview box at 360 CSS px the row is two lines (387.6 against 312, 75.6 over), a fixed assertion since the margin is large; no other wrap is asserted by a number: not `en` at 360 (19.1 over in this engine), not `ru` at 1600 shown (7.9 spare), not any width where the margin is small, since the font and the engine move the widths
- **AND** in every case no box is wider than the row, the legend and the word of 100 letters wrap anywhere and are never clamped, the lists and the page have no horizontal scroll (at 360 CSS px too, web-client R7), the native box of a radio is centred on its word's line (within 1 CSS px), and a focused box is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-true-false/R4-S6 Picks are local without `onAnswer`, kept by statement index while the statement keeps its text, and controlled with it
- **GIVEN** the `View` of R4-S1 with "True" picked in statement 1 and "Not stated" in statement 2, then rendered again with the content where the text of statement 1 is changed, then with `allowNotStated` false, then with `allowNotStated` true again, then with a third statement given a pick, removed and added again as the last one with another text, then with the first statement removed so that the others shift, then with `answer`, `onAnswer`, `disabled` and `errors` props given (a component test)
- **WHEN** the content changes as said, and a box is pressed in the last run
- **THEN** a pick survives only while the projected statement at its index keeps the same text: after the retyped text the pick of statement 1 is dropped and statement 1 is shown unchecked, and the pick of statement 2 stays; after `allowNotStated` is false the pick "Not stated" of statement 2, an answer that no longer exists, is dropped and the other state stays, and after `allowNotStated` is true again statement 2 is shown unchecked, since the dropped pick does not come back
- **AND** a pick for a statement index that no longer exists is dropped, and a statement added again at that index is shown unchecked
- **AND** when the first statement is removed and the others shift, the pick of a shifted statement is dropped unless the statement now at its index has the same text, so no pick lands on another statement
- **AND** with the controlled props given the `View` is controlled (web-item-true-false R5): the picks shown are `answer`, a press calls `onAnswer` with the whole array and changes no state of its own, `disabled` disables the boxes and `errors` marks the statements; the local picks of the runs above are the mode without `onAnswer`, which the previews and the lesson preview page use

#### Scenario: web-item-true-false/R4-S7 The preview follows the typed statements and the setting and keeps the picks by index
- **GIVEN** a selected true-false item with the statements of R2-S1, in the editor at 80rem and wider (a component test, the preview delay passed), with "True" picked in statement 1 and "Not stated" in statement 3 in the preview (a pick survives only while the projected statement at its index keeps the same text)
- **WHEN** the teacher types "s" at the end of the text of statement 1, and in further runs changes the text of statement 2, adds a statement and fills it, presses "Down: Statement 1", unchecks "Allow “not stated”" and checks it again, and clears the text of statement 2
- **THEN** after the preview delay the preview shows the current statements; in the first run the statement reads "…s" and its pick is dropped (its text changed), while the pick of statement 3 stays
- **AND** in the second and third runs the picks stay (the text of statement 2 is not picked) and the new statement appears unpicked; in the fourth run the pick of statement 1 is dropped (another text now stands at index 0) and the pick of statement 3 stays (the same text at index 2) (a pick follows its index and its text, preview only); in the fifth run the preview shows "True" and "False" only while the setting is off, the pick "Not stated" is dropped and it does not come back when the setting is checked again; in the sixth run the statement with a blank text is left out of the preview, statement 1 keeps its pick, and the pick of statement 3 (index 2, where no statement stands now) is dropped, so statement 3, now at index 1, shows unchecked (no pick stands at index 1)
- **AND** the statements are shown in the stored order in every run, never shuffled, and the preview never shows an answer of the item, whatever the editor holds

#### Scenario: web-item-true-false/R4-S8 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected true-false item whose statements have every text cleared by the teacher, in a second run one complete statement and one statement with a blank text, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box and no fieldset, the second shows the one complete statement only, and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a pick made, the picks are cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another true-false item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-true-false/R4-S9 The lesson preview page shows the statements and sends nothing
- **GIVEN** a lesson with a true-false item of two statements, a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher picks an answer in each statement and changes the pick
- **THEN** the item shows its title when it has one, each statement as a fieldset with its legend and the option boxes in the reading column, in the stored order, with the picks as checked radios, and the page mounts the `View` for this type where it showed "This item cannot be shown yet." before
- **AND** no request is sent for the picks, nothing is announced by the View itself, there is no form and no button of the item besides the native inputs, and the DOM holds no `data-*` attribute that tells a right answer

#### Scenario: web-item-true-false/R4-S10 A student sees the answer form of the live statements with one Send button
- **GIVEN** the application's registry and a student's lesson page holding a true-false item (its `content` the student's shape `{"allowNotStated": true, "statements": [{"text": ...}, ...]}` as the backend gives it, and in another item `{"statements": [...]}` with `allowNotStated` absent), a theory item and an item of an unregistered type, in a component test over a stubbed lesson in `en` and in `ru`, and a browser test at 360 CSS px (the phone projects set the viewport to 360) and at 1280 CSS px (the item column measured in this change: 336 CSS px at 360 and 640 at 1280)
- **WHEN** the page is shown and the student picks an answer
- **THEN** each true-false item shows its statements in exactly the order received (the `View` never shuffles them), with "Not stated" only where `allowNotStated` is true, in the answer form with one "Send" button, since its entry has an `AnswerResult` (web-student-content R3-S3); the pick is shown as a checked input, and a pick alone sends no request (only "Send" does, R5-S3)
- **AND** the wrap follows the rule of R4-S5 read from the DOM in the run (one row exactly when the box widths plus the gaps are at most the row's content width; for information the three boxes are 331.1 in `en` and 387.6 in `ru` against 640 at 1280 and 336 at 360), with no horizontal scroll; the one fixed assertion is `ru` at 360 CSS px, two rows (387.6 against 336, 51.6 over); `en` at 360 (4.9 spare) and `ru` at 412 (0.4 spare) are not asserted
- **AND** this is the answer form of R5 and R6: the line "This item cannot be shown yet." is not shown for this type, the unregistered item keeps its muted line and the theory item is shown as usual

### Requirement: R5 The student sends a true-false answer

The `View` of `true-false` SHALL be controlled by `answer`, `onAnswer`, `disabled` and `errors` over `(string | null)[]`, one code per statement (`null` for none). It reports the fitted array on mount, `check` marks every unanswered statement, a statement is a `<fieldset disabled>` while busy or held, and a 400 at `answer[i]` marks that statement's fieldset with a message.

#### Scenario: web-item-true-false/R5-S1 The controlled View shows the answer by statement and reports the fitted array
- **GIVEN** the `View` of a true-false content of three statements with `allowNotStated` true and `onAnswer` given (a component test), UI language `en`, and in a second run `ru`
- **WHEN** it is shown with `answer` `undefined`, then with `["true", null, "not-stated"]`, then with `["false", "maybe", 5, "true", "false"]`, then on a fresh mount with `["not-stated", null, null]` and `allowNotStated` false, then on a fresh mount with a content of two statements and an `answer` of that length that fits it, and then rendered again with a content of four statements
- **THEN** with `undefined` nothing is checked and `onAnswer` is called once, on mount, with `[null, null, null]`; with `["true", null, "not-stated"]` "True" of statement 1 and "Not stated" of statement 3 are checked, statement 2 has no pick, and `onAnswer` is not called
- **AND** with `["false", "maybe", 5, "true", "false"]` only "False" of statement 1 is checked (a value that is no offered code, and a non-string, is no pick) and `onAnswer` is called once with the fitted `["false", null, null]`; with `allowNotStated` false the stored `"not-stated"` is fitted to `null`, nothing is checked in statement 1 and `onAnswer` is called once with `[null, null, null]`; a rerender with a misfit `answer` calls nothing
- **AND** on a fresh mount with a fitting `answer` `onAnswer` is not called, and a rerender with a content of four statements calls it once with the answer fitted to the statement count (missing statements `null`, extra ones dropped), never twice for the same value, and only when `answer` does not already fit; the picks live only in `answer`: the `View` keeps no picks of its own while `onAnswer` is given, and a press before the report effect is not overwritten by the old answer

#### Scenario: web-item-true-false/R5-S2 A press reports the whole array and a statement holds one pick
- **GIVEN** the controlled `View` of R5-S1 with three statements, `allowNotStated` true and `answer` `[null, null, null]` (a component test)
- **WHEN** the student presses "False" of statement 1, then "True" of statement 1, then "Not stated" of statement 3, and then, in a browser test at 1280 CSS px on `desktop-chromium`, focuses a group and presses ArrowDown
- **THEN** `onAnswer` is called after each press with the whole array: `["false", null, null]`, `["true", null, null]` and `["true", null, "not-stated"]`; the other statements keep their codes and a radio holds one pick per statement
- **AND** the groups keep their native keys (Tab one stop per group, ArrowDown moves the checked radio and changes it once, Space checks a focused unchecked radio), the `View` has no key handler, and the codes are `true`, `false` and `not-stated`, never the localized words

#### Scenario: web-item-true-false/R5-S3 Send sends one code per statement, and the stored array comes back
- **GIVEN** a lesson page with a true-false item of three statements (`allowNotStated` true; statements "The sun is a star.", "A whale is a fish." and "Water boils at 100 degrees at any height.", right answers `true`, `false` and `false`, none "not stated", so the setting can be switched off later) over the real backend and a log of the requests (a browser test; its component part is over a stubbed lesson), UI language `en`
- **WHEN** the student picks "True", "False" and "Not stated" for the three statements in the stored order and presses "Send"
- **THEN** one `PUT` goes to the item's answer path with the body `{"answer": ["true", "false", "not-stated"]}`, the codes of the stored order, the item shows the result of R6, and the entry has no `answerBody`, so the body is the default `{answer: value}`
- **AND** the body is never `{answer: undefined}`, and a statement the student has not answered is never sent (R5-S4)

#### Scenario: web-item-true-false/R5-S4 Send with an unanswered statement sends nothing and marks every unanswered one
- **GIVEN** a lesson page with the item of R5-S3, "False" picked in statement 2 and statements 1 and 3 left unanswered, a log of every request, UI language `en`, in a second run `ru`, in a third run all three unanswered, and in a fourth run a stored `"not-stated"` in statement 3 with `allowNotStated` now false (a component test over a stubbed lesson, and a browser test over the real backend with the setting switched off by the teacher through the API after the answer was stored; the edit bumps the item version, so on a fresh load the frame also shows the item-changed note of R6-S7, and the run asserts the marks, the message and that no banner is shown, whatever the note)
- **WHEN** the student presses "Send" with the mouse
- **THEN** no request is sent and the item's `check` returns `REQUIRED` at every unanswered statement and nothing else (a statement with a pick, including a pick of the real "Not stated", is not refused); the fieldsets of statements 1 and 3 are marked, each with `aria-invalid="true"`, `tabindex="-1"` and an `aria-describedby` naming its message, and the message "Choose an answer." («Выберите ответ.») stands under that statement's boxes (inside the fieldset, via `ui/UnitMessages` with `inset`: the alert icon and danger `--text-small` text, no number, no `role="alert"`), while statement 2 is not marked
- **AND** focus is on the fieldset of statement 1, the first marked one, by the frame's unit focus; the test asserts the focus and the message and does not assert a focus ring, since `:focus-visible` shows a ring on a script focus only after a keyboard press, so the message is the visible cue and never colour alone (icon and text); the boxes get no danger border, the picks stay, no banner is shown and the live region is not written
- **AND** in the third run all three are marked and focus goes to the first, and in the fourth run the stored `"not-stated"` is fitted to `null` (R5-S1) so statement 3 is marked "Choose an answer."

#### Scenario: web-item-true-false/R5-S5 A pick clears the mark of its statement only, and the next send checks everything again
- **GIVEN** the item of R5-S4 after a failed send, with statements 1 and 3 marked, and in a component test the `View` with `errors` `{0: ["REQUIRED"], 2: ["REQUIRED"]}`
- **WHEN** the student picks "True" in statement 1, and then presses "Send" with statement 3 still unanswered
- **THEN** after the pick statement 1 has no `aria-invalid`, no `tabindex` and no message, its `aria-describedby` is gone, statement 3 stays marked with its message, and no request is sent by the pick
- **AND** the second send finds statement 3 unanswered, sends nothing, marks it again (the frame gives the `View` a new `errors` value and the `View` resets its record of changed statements in the render that receives it, derived from the identity of `errors`, never in an effect, so the frame's focus in the commit that applies the errors finds the marked fieldset) and moves focus to it; a pick in statement 3 and a third send then sends the body of R5-S3
- **AND** the same holds for a message that came from a 400 (R5-S7): it goes as soon as the pick of its statement changes

#### Scenario: web-item-true-false/R5-S6 While busy or held every statement is disabled and focus comes back
- **GIVEN** the item of R5-S3 on the lesson page with the `PUT` held (a browser test; the component part is over a stubbed lesson), and in a second run the answers read failing so that the frame is held
- **WHEN** the student focuses a radio and sends with Enter on it (as R5-S9), while the request is pending, and after it ends; in another run the student presses "Send" with the mouse
- **THEN** while the `PUT` is held every statement is a natively disabled `<fieldset>` and its boxes have `--opacity-disabled`, `cursor: not-allowed` and no hover change, with the checked look kept, "Send" is disabled and reads "Sending…" («Отправка…») at its kept width, and the old result block is `aria-busy` and not dimmed
- **AND** after the Enter send ends focus returns to the radio that had it (enabled again), and after the mouse send it stays on "Send", which a mouse press focuses in Chromium and not in WebKit, so that run asserts focus on "Send" only in Chromium; in the held run the fieldsets and "Send" are natively disabled with no busy label; the boxes use `ChoiceInput` unchanged, since the disabled state comes from the fieldset, and there is no "Clear choice" button, since every statement has a right answer and a pick can always be changed

#### Scenario: web-item-true-false/R5-S7 A 400 at a statement marks its fieldset and shows its message
- **GIVEN** a lesson page with a true-false item of three statements with `allowNotStated` true, a student who loaded it, and then the teacher switches "Allow “not stated”" off through the API (real backend; the item of R5-S3, whose right answers are `true`/`false` only, since the backend refuses the edit with a right answer "not stated"); the student has picked "Not stated" in statement 2 and an answer in each of the others and presses "Send" with the mouse (a browser test), UI language `en`, and in a second run `ru`
- **WHEN** the 400 arrives at `answer[1]`
- **THEN** only the fieldset of statement 2 is marked: it has `aria-invalid="true"`, `tabindex="-1"` and an `aria-describedby` naming its message, and the message stands under that statement's boxes, in the place and look of R5-S4, and reads "This answer is no longer available. Reload the lesson and choose again." («Этот ответ больше недоступен. Загрузите урок заново и выберите ответ снова.»)
- **AND** every code at `answer[i]` (INVALID_TYPE, INVALID_FORMAT and any unknown code) reads this text, with no branch per code (a component test with `errors` of each code); focus is on that fieldset by the frame, with no focus ring asserted, the picks stay, no banner is shown and no other statement is marked
- **AND** in a component test `errors` `{5: ["INVALID_FORMAT"]}` on three statements marks no fieldset and draws nothing at any statement (web-student-content R4-S17), and a 400 that carries both `answer` and `answer[i]` shows only the frame's banner (R4-S16), no statement marked

#### Scenario: web-item-true-false/R5-S8 A 400 at the answer, a missing item, a locked answer and any other failure are the frame's banners
- **GIVEN** the item of R5-S3 and the failures: a 400 at `answer` (the teacher added a statement after the load, so the length is wrong), a 404, a 409 locked answer, a 413 and a network error, on the real backend or stubs
- **WHEN** the student presses "Send" with every statement answered
- **THEN** a 400 at `answer` shows the frame's item-changed banner with "Reload" (web-student-content R4-S11), no fieldset is marked and no message is shown; the other failures show the banners of web-student-content R4-S12 and R4-S13
- **AND** the picks stay in every case, and the entry adds no text of its own for these

#### Scenario: web-item-true-false/R5-S9 Enter on a radio sends natively and the entry adds no key handler
- **GIVEN** the lesson page of R5-S3 with every statement answered, in Chromium and in WebKit (a browser test)
- **WHEN** the student focuses a radio and presses Enter
- **THEN** the form submits as it does for "Send" (a request is sent with the picks as they stand) and a result line appears, since the native radio submits a form on Enter; with an unanswered statement the same press is refused by `check` as in R5-S4 and sends nothing
- **AND** the entry has no `keydown` handler on the boxes, and Space and ArrowDown behave as in R5-S2

#### Scenario: web-item-true-false/R5-S10 The statements, messages and Send fit a phone in English and Russian
- **GIVEN** a true-false item of 25 statements, one of 500 characters and one with a word of 100 letters with no space, with `allowNotStated` true, and a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, with Send pressed with nothing picked (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the page is shown and the check has marked every statement
- **THEN** the fieldsets are full width in one column, the boxes wrap as R4-S5 says, the messages wrap, "Send" is full width below 64rem, the page has no horizontal scroll, and the marked fieldset that has focus is not hidden by the tab bar
- **AND** a touch pointer shows no sticky hover border and the boxes keep at least `--control-height`

### Requirement: R6 The result and the stored answer of a true-false item

A true-false item SHALL give the student no result rows. After a result, each statement is marked in place (web-student-content R5): on the picked box, or at the legend with no pick, a wrong one with "Right answer: <word>" under its boxes. After a reload the stored picks are checked; a changed item has the note and no marks. The teacher's results page draws one stacked `ui/ResultRows` row per statement: mark, statement, "Your answer: <word>" or "No answer", and the right answer when wrong.

#### Scenario: web-item-true-false/R6-S1 A correct result has a row for every statement
- **GIVEN** a lesson page with a true-false item (statement 1 "London is the capital of France." right answer false; statement 2 "Water boils at 100 degrees Celsius at sea level." right answer true; statement 3 "The guide speaks Italian." right answer not stated, `allowNotStated` true), an answer sent with "false", "true" and "not-stated", UI language `en`, and in a second run `ru` with a Russian item (a component test over a stubbed lesson, and a browser test over the real backend)
- **WHEN** the result is read back
- **THEN** the item line is "Correct" with no list "Result per statement"; in each statement the picked box is marked correct (success border and fill, the `right` icon at its end; this mark look replaces the checked look, also while busy or held, web-item-true-false/R5-S6), the other boxes are not, and there is no "Right answer" text
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per statement" («Результат по утверждениям») of three `layout="stacked"` rows, one `ResultRow` each: a `right` icon with the hidden word "Correct", the statement text in weight 600 through `PlainText` with the content `lang`, no statement number, and "Your answer: False", "Your answer: True" and "Your answer: Not stated" («Ваш ответ: Неверно», «Ваш ответ: Верно», «Ваш ответ: Не указано»), no "Right answer" line; the words are the `items.trueFalse.answer.*` texts in the UI language, the texts are shown literally, and `src/items/true-false/` holds no CSS rule for rows or messages: they are the CSS of `ui/ResultRows` and `ui/UnitMessages`

#### Scenario: web-item-true-false/R6-S2 A wrong result marks each statement and gives the right answer under a wrong one
- **GIVEN** the item of R6-S1 with the answer "true", "true" and "false", a real backend, UI language `en` and in a second run `ru`
- **WHEN** the result is read back
- **THEN** the item line is "Not correct" with no list and every statement is marked whatever the item result is: statement 1's "True" box is marked wrong with "Right answer: False" under its boxes; statement 2's "True" box is marked correct with no line; statement 3's "False" box is marked wrong with "Right answer: Not stated"
- **AND** the right answer is the word of `acceptedAnswers[i][0]` and the mark is the backend's `marks[i]`, the client compares no answer with the right one, the item is `correct` only when every mark is `correct`, and the lines wrap anywhere and are never clamped
- **AND** the `AnswerResult` of the teacher's results page shows the same facts as rows: statement 1 `wrong` (danger text, hidden word "Not correct") with "Your answer: True" and the muted "Right answer: False", statement 2 `right` with "Your answer: True" and no right-answer line, statement 3 `wrong` with "Your answer: False" and "Right answer: Not stated"; the rows are `--space-group` apart, the lines of a row at most `--space-adjacent` apart, their text wrapping anywhere and never clamped

#### Scenario: web-item-true-false/R6-S3 A missing or unknown answer reads "No answer" or shows no answer line
- **GIVEN** a content of three statements with `marks` `["wrong", "correct", "wrong"]`, `acceptedAnswers` `[["true"], ["false"], ["true"]]`, UI language `en`, in a second run `ru`, and the answers `[null, "false", "maybe"]`, `[null, "false", 7]` and a stored answer with an unknown code in `acceptedAnswers` `[["true"], ["false"], ["perhaps"]]` (component tests over the entry, and a browser test over the real backend for a stored `null`)
- **WHEN** the result is shown
- **THEN** on the lesson page a statement with a `null` answer has the `wrong` icon at its legend, no marked box and "Right answer: True"; a statement whose stored code no box can show ("maybe", 7) has no mark; an unknown right-answer code shows the mark and no right-answer line, and never the raw code
- **AND** in the `AnswerResult` of the teacher's results page a `null` element reads "No answer" («Нет ответа») with, on a wrong mark, "Right answer: True"; an answer code that is none of `true`, `false` and `not-stated` (or not a string) shows no "Your answer" line and never the raw code, and an unknown right-answer code shows no "Right answer" line; the row keeps its mark from `marks`, and a stored `null` in a wrong item still draws a row for that statement

#### Scenario: web-item-true-false/R6-S4 After a result the picks stay editable, the boxes carry no marks, and a new send replaces the rows
- **GIVEN** the wrong result of R6-S2 on the lesson page
- **WHEN** the student changes the pick in statement 1, restores it, changes it again and presses "Check"
- **THEN** while statement 1 differs from its checked pick no box of it carries a mark, it has no right-answer line, the newly picked box has the usual checked look, the other statements keep their marks, the item line is unchanged and no message is shown; restoring the pick brings the mark and line back
- **AND** after the new send is read back the marks and the line follow the new answer, and the old block stays `aria-busy` while the request runs

#### Scenario: web-item-true-false/R6-S5 Rows that do not line up are not drawn
- **GIVEN** the `AnswerResult` and the `View` of the entry (component tests) with a content of three statements, UI language `en`
- **WHEN** each is given `marks` of two entries, then `acceptedAnswers` of two arrays, then `answer` of two entries, then `answer` that is not an array, then a mark that is neither `correct` nor `wrong`, then an accepted list that is not a list of strings, then valid inputs of three statements
- **THEN** for each of the first six the `AnswerResult` renders nothing and the `View` marks nothing (the item line alone stays, the frame's), and for the last three rows and three marks are drawn
- **AND** the check uses `isMarkList` and `isAcceptedList` of `items/resultUnits.ts`, and neither component throws, also for a content with no statement

#### Scenario: web-item-true-false/R6-S6 A reload shows the stored picks and the result
- **GIVEN** a lesson page whose stored answer for the true-false item is `["true", null, "not-stated"]` with its result (a component test over the page, and a browser test over the real backend after a reload)
- **WHEN** the page is shown
- **THEN** "True" of statement 1 and "Not stated" of statement 3 are checked, statement 2 has no pick, no message or banner is shown, nothing is announced for the picks, and statements 1 and 3 are marked on their boxes and statement 2 at its legend as the stored `marks` say, with no list
- **AND** the `View` is editable, a stored code that is not offered (a `"not-stated"` while `allowNotStated` is false, an unknown code) is fitted to no pick with no message until Check and no mark on that statement, and the fitted array is reported on mount (R5-S1)

#### Scenario: web-item-true-false/R6-S7 A changed item shows the note and no rows, and the picks that no longer exist are dropped
- **GIVEN** a stored answer sent before the teacher rewrote a statement and switched "Allow “not stated”" off, with `itemChanged` true and the marks and the accepted answers of the snapshot (a component test over the page, and a browser test over the real backend with two sessions), UI language `en` and `ru`
- **WHEN** the page is shown
- **THEN** the frame shows the neutral note "The teacher changed this item after your answer." above the item line, draws no rows and gives the `View` no checked result, so nothing is marked and no right answer is shown, while the `View` shows the stored picks that are still offered
- **AND** a stored `"not-stated"` that is no longer offered is dropped silently (nothing checked, no message until Check), and the entry has no `itemChanged` prop

#### Scenario: web-item-true-false/R6-S8 The rows fit a phone screen in English and Russian
- **GIVEN** a wrong result of a true-false item of 25 statements, one of 500 characters and one with a word of 100 letters, a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, and the teacher's results page for that answer at 360 CSS px (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the result is shown
- **THEN** the boxes of every statement are marked with their icons inside the column, the statements and right-answer lines wrap anywhere and are never clamped, and the page has no horizontal scroll
- **AND** "Check" is full width below 64rem
- **AND** on the teacher's results page the rows are one column, the statements, answers and right-answer lines wrap anywhere and are never clamped, the text of a row starts under the result word, and the page has no horizontal scroll

#### Scenario: web-item-true-false/R6-S9 The teacher's results page shows the same rows, with no content language when the course read failed
- **GIVEN** a student's wrong answer to a true-false item and the teacher's results page `/teacher/courses/<courseId>/students/<studentId>/lessons/<lessonId>` at 1280 and 360 CSS px, UI language `en` and `ru`, with the course read failed so the page passes `lang` `''` (a component test over `AnswerResultItem` with `lang` `''`, and a browser test that stubs the course read), and in a second run the course language `en`
- **WHEN** the page is shown
- **THEN** the item shows its rows (marks with hidden words, the statement, "Your answer" or "No answer", "Right answer" for a wrong statement), the content is `project(payload)` of the stored payload, and no `lang` attribute is set on the texts when the language is `''`; in the second run the texts carry `en`
- **AND** no code of the page changes, since it renders the entry's `AnswerResult` generically, and a statement that no longer lines up draws no rows

#### Scenario: web-item-true-false/R6-S10 The mark's description and a refused statement
- **GIVEN** an answered true-false item with statement 1 picked and wrong and statement 2 stored as `null` and wrong, in a second run its own stored answer with both statements picked, statement 1 wrong and statement 2 right, and a `PUT` answering 400 with `errors` `answer[0]` `INVALID_FORMAT`, and in a third run the item is `locked` with the stored answer of the first (component tests and a browser test)
- **WHEN** in the first run the student reads the controls, moves the pick of statement 1 with the arrow keys and back, and presses "Check"; in the second presses "Check" with every statement unchanged; in the third looks at the page
- **THEN** the checked radio of statement 1 is described by "Not correct" and its right answer and statement 2's `fieldset` by the same; every radio keeps its accessible name, none has `aria-invalid`, and the icons are `aria-hidden`
- **AND** the arrow key removes the mark and the key back restores it, with focus on the radio the key moved to
- **AND** in the third run every box has `--opacity-disabled`, a marked box whole with its icon (R5-S6), and keeps its mark, while a legend icon and the right-answer lines are not dimmed
- **AND** in the first run the refused send shows statement 2 its "Choose an answer." and no mark while statement 1 keeps its mark; in the second run statement 1 shows its message and no mark while statement 2 keeps its mark
