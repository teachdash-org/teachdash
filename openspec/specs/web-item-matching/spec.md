# web-item-matching Specification

## Purpose
The Matching item in the web client: the teacher's pairs editor, where 2 to 25 rows of a left
and a right text are typed, moved and removed, the check before Save and the backend 400 shown
under the input of its row, the interactive view where a student selects an item and then its
match in the item preview, the lesson preview and the student page, and the item's row in the
lesson outline, in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The Matching type and its pairs editor

The client SHALL register the item type `matching` ("Matching", short name "Match") as the fourth registry entry, in the picker group "Order and match". Its `Editor` is a list of 2 to 25 rows of a left and a right text input with "Up", "Down" and Remove, "Add pair" and a counter "Pairs: n of 25"; it emits `{pairs}`, plus `extraRights` (R7), on each change, never on mount, and stores texts as typed. A new item opens as a draft: `initialPayload` returns `null`, `draftPayload` two empty pairs.

#### Scenario: web-item-matching/R1-S1 The matching entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the entry of the code `matching` is read and its functions are called
- **THEN** it is the fourth entry of the registry, after Theory, gap fill and the list choice, its names are the keys `items.types.matching.short`, `.full` and `.description` of the catalogue ("Match", "Matching", "The student matches left and right items."; «Пары», «Соответствие», «Ученик соотносит элементы левой и правой колонок.»), and its icon is `tMatching`
- **AND** `initialPayload("en")` and `initialPayload("ru")` return `null`, and `draftPayload("en")` and `draftPayload("ru")` return `{"pairs": [{"left": "", "right": ""}, {"left": "", "right": ""}]}`, a new object on each call
- **AND** the entry has an `AnswerResult` and a `check`, and no `answerBody` (the default body `{answer: value}` carries the right texts): the student's answer and result are R5 and R6 of this capability

#### Scenario: web-item-matching/R1-S2 The editor is a labelled group of pairs with a hint, named inputs and named buttons
- **GIVEN** a selected matching item with the pairs `{"apple", "яблоко"}`, `{"dog", "собака"}` and `{"house", "дом"}`, UI language `en`, in a second run a Russian course and the UI language `ru` with the pairs `{"Москва", "Russia"}` and `{"Париж", "France"}` (a component test)
- **WHEN** the editor is shown
- **THEN** below the Title field there is a group named "Pairs" («Пары»), a muted `--text-small` hint above the rows that reads "Each row is one pair. Students see the left items in this order and the right items shuffled. Use 2 to 25 pairs. Left items can have up to 100 characters, right items up to 500." (Russian «Каждая строка задаёт одну пару. Ученики видят левые элементы в этом порядке, а правые перемешанными. Нужно от 2 до 25 пар. В левом элементе не больше 100 символов, в правом не больше 500.»), and the group is described by the hint
- **AND** the rows are the items of one ordered list, in the stored order; each row has two native single-line text inputs named "Pair 1, left item" and "Pair 1, right item" (Russian «Пара 1, левый элемент» and «Пара 1, правый элемент»), holding the stored texts, carrying the content language as `lang`, with no `maxlength` and no key handler of the page, and the buttons "Up: Pair 1", "Down: Pair 1" («Вверх: Пара 1», «Вниз: Пара 1») and an icon button `close` named "Remove pair: apple" («Удалить пару: apple»), whose tooltip reads "Remove pair" («Удалить пару»)
- **AND** a row whose left text is empty or blank has the Remove name "Remove pair: Pair 2" (Russian «Удалить пару: Пара 2»), the row's number in place of the text
- **AND** under the list stand the quiet button "Add pair" («Добавить пару») with the `plus` icon and the counter "Pairs: 3 of 25" («Пар: 3 из 25»), and the Title field, the footer and the preview area are those of the Theory editor

#### Scenario: web-item-matching/R1-S3 The rows are a grid under a heading row when the list is wide and stacked with visible labels when it is narrow
- **GIVEN** a matching item with three pairs in the editor of a single column at 1280 CSS px (a list at least as wide as the threshold of design.md decision 3, tuned so that this editor is wide), in a second run at 360 CSS px, in a third run with the UI language `ru` at 360 CSS px, and in a fourth run at 1600 CSS px on `desktop-chromium` only, with the tree shown, where the editor is the two-column one and its rows list is about 420 CSS px (26rem) wide, narrower than the threshold (a browser test)
- **WHEN** the editor is shown
- **THEN** in the first run a heading row "Left item" and "Right item" (Russian «Левый элемент», «Правый элемент») stands above the rows, hidden from assistive technology, each row is one line of the two inputs in equal columns and the three actions, the actions are aligned with the top of the inputs, the inputs show no label of their own, and the accessible names of R1-S2 are unchanged
- **AND** in the second and third runs there is no heading row, each input shows its label ("Pair 1, left item") above it, the three actions of the row stand on one line under the inputs and start at the left edge, the rows are separated by a `--color-divider` rule with `--space-group` spacing, and the page has no horizontal scroll
- **AND** in the fourth run the rows are stacked as in the second, with no heading row and each input showing its label, although the screen is wide: the switch follows the list's own width (a container query), not the viewport
- **AND** in every run each of "Up", "Down" and "Remove pair" is at least `--control-height` high for a touch pointer (`--row-action-size` for the icon button with a mouse), the buttons do not touch each other or the inputs, and the focus ring of each control is complete

#### Scenario: web-item-matching/R1-S4 The counter follows the rows, Remove stops at 2 pairs and Add at 25
- **GIVEN** the editor of R1-S2 over an item with two pairs, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the editor is shown (state A, two pairs), then "Add pair" is pressed once (state B, three pairs), then pressed until the rows number 24 (state C), then once more (state D, 25 pairs), and then "Remove pair" is pressed once (state E, 24 pairs)
- **THEN** in state A the counter reads "Pairs: 2 of 25", every "Remove pair" is natively `disabled`, and "Add pair" is enabled
- **AND** in state B the counter reads "Pairs: 3 of 25" and every "Remove pair" is enabled; in state C the counter reads "Pairs: 24 of 25" and "Add pair" is enabled
- **AND** in state D the counter reads "Pairs: 25 of 25" (Russian «Пар: 25 из 25») in the same look as in state C, "Add pair" is natively `disabled` with the disabled opacity, every "Remove pair" is enabled, and no row can be added by any key; in state E "Add pair" is enabled again and the counter reads "Pairs: 24 of 25"
- **AND** the counter is in tabular figures, is no live region and has no `role`, nothing is announced when it changes, and a disabled control shows no tooltip

#### Scenario: web-item-matching/R1-S5 Typing emits the pairs as typed, mounting emits nothing
- **GIVEN** the editor of R1-S2 shown over a saved item with no unsaved changes (the pairs apple, dog, house of R1-S2; a component test)
- **WHEN** it mounts, then the teacher types "s" at the end of the left text of pair 1 and deletes it again, then clears the left text of pair 1 and types `go ` (a trailing space), clears the left text of pair 2 and types `Go`, clears the left text of pair 3 and types `go`, and sets the right text of pair 1 to `go`
- **THEN** the mount calls no `onChange` and the note reads "Saved" with "Discard" disabled; each typed or deleted character calls `onChange` once with `{"pairs": [...]}` holding every row as `{"left", "right"}` in row order, so after the first "s" the note reads "Unsaved changes", and after the deletion of that "s" the payload equals the saved one (the first row's left is "apple" again), the note reads "Saved" and "Discard" is disabled again
- **AND** the texts are stored as typed: `go ` with its space, `Go` and `go` as three different lefts, and a left that equals a right, with nothing trimmed, case-folded or normalised, and no row is dropped or reordered by typing

#### Scenario: web-item-matching/R1-S6 "Add pair" appends an empty row and focuses its left input
- **GIVEN** the editor of R1-S2 over a saved item with two pairs at 1280 CSS px, and in a second run at 360 CSS px with the page scrolled to the end of the list (a component test and a browser test)
- **WHEN** the teacher presses "Add pair"
- **THEN** a third row is appended last with two empty inputs named "Pair 3, left item" and "Pair 3, right item", `onChange` is called once with the payload plus `{"left": "", "right": ""}`, the counter reads "Pairs: 3 of 25", and focus is on the new row's left input, not on `<body>` and not on the disabled button
- **AND** in the second run the new row is scrolled into view and its left input is not hidden by the sticky footer or the tab bar, and no request is sent in either run

#### Scenario: web-item-matching/R1-S7 "Remove pair" removes its row and puts focus on a named control
- **GIVEN** the editor of R1-S2 over a saved item with the pairs `{"apple", "яблоко"}`, `{"dog", "собака"}`, `{"house", "дом"}` and `{"tree", "дерево"}` (a component test)
- **WHEN** the teacher presses "Remove pair: dog", then "Remove pair: tree" (the last row), and then tries to press a Remove button at two pairs
- **THEN** after the first press the rows read apple, house, tree, `onChange` is called once with the three pairs, the counter reads "Pairs: 3 of 25", and focus is on the left input of the row that took the removed row's place ("Pair 2, left item", holding "house")
- **AND** after the second press, the removed row being the last, focus is on the left input of the row before it ("Pair 2, left item"), the rows read apple, house, and every Remove button is natively disabled, so a third press does nothing
- **AND** no confirmation is asked (the form has "Discard"), no request is sent, the numbers of the remaining rows follow their position, and focus is never on `<body>`

#### Scenario: web-item-matching/R1-S8 "Up" and "Down" move a row and focus follows it
- **GIVEN** the editor of R1-S2 over a saved item with the pairs apple, dog, house in that order, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Down: Pair 1", then "Down: Pair 2" (the same row, now second), then "Up: Pair 3" (the same row, now last), and in a further run on a fresh list presses "Up: Pair 3", then "Up: Pair 2"
- **THEN** after the first press the rows read dog, apple, house with `onChange` called once, the moved row's own "Down" button (now named "Down: Pair 2") has focus, and "Up" of the first row and "Down" of the last row are natively `disabled` at every moment
- **AND** a move that brings the row to the last position puts focus on the row's "Up" (after the second press, rows dog, house, apple: "Up: Pair 3"), and a move to the first position puts focus on its "Down" (in the further run after the second press, rows house, apple, dog: "Down: Pair 1"), never on the disabled button and never on `<body>`, as web-content-items R3-S8 and R3-S9 say for items; any other move leaves focus on the same button of the moved row (after the third press, rows dog, apple, house: "Up: Pair 2")
- **AND** the texts, the counter and the row messages (R2-S8) move with the row, the values typed in a row stay with it, and no request is sent

#### Scenario: web-item-matching/R1-S9 The rows are rewritten from the payload only when it no longer matches
- **GIVEN** the editor of R1-S2 over a saved item with the pairs apple, dog, in which the teacher has typed "s" at the end of the left text of pair 2 with the caret in the middle, and a component test over a stubbed save
- **WHEN** the teacher types another character, then a Save succeeds with the answer's payload equal to what was sent, then in a second run presses "Discard" and confirms "Discard changes", and in a third run the draft is reset by "Load saved version" (web-content-items R8-S17)
- **THEN** while typing and after the Save the texts, the caret and the focus stay as typed in the same input (the rows keep their own identity)
- **AND** after "Discard changes" or "Load saved version" the rows show the saved pairs, and the messages and marks of an earlier Save are gone

#### Scenario: web-item-matching/R1-S10 A pick of "Matching" opens the draft and the first Save creates the item, against the real backend
- **GIVEN** the real backend, a teacher with a course whose target language is `en`, a lesson with a part holding no item, and the picker open, at 1280 CSS px (`desktop-chromium`) and in a second and a third run at 360 CSS px (`phone-chrome` and `phone-safari`)
- **WHEN** the teacher activates the entry "Matching", types `go` and `идти` into pair 1 and `walk ` (a trailing space) and `ходить` into pair 2, and presses "Save" once
- **THEN** after the pick no request of any kind has been sent, the editor shows two empty rows with the counter "Pairs: 2 of 25", both "Remove pair" buttons disabled, and the muted preview line "Appears here after you save the item." stands in place of the box (web-content-items R15-S1, R15-S2)
- **AND** at 1280 CSS px the part holds one row "Match, Not saved yet" with `?item=new`; at 360 CSS px no draft row is shown, since the outline is not shown (R15-S3), and `?item=new` is in the address
- **AND** after "Save" exactly one `POST` is sent with the body `{"type": "matching", "payload": {"pairs": [{"left": "go", "right": "идти"}, {"left": "walk ", "right": "ходить"}]}}` and no `title` key (R16-S1), the trailing space of "walk " kept
- **AND** the answer 201 gives the new id in the address, the note "Saved", the preview box with the two lists, and focus on the editor heading (R16-S2); at 1280 CSS px the part holds exactly one row "Match, go - идти" with the new id, and at 360 CSS px the editor view stays (R16-S3), and after the title bar's back button the outline shows that one row

#### Scenario: web-item-matching/R1-S11 Discarding an edited matching draft sends nothing, against the real backend
- **GIVEN** the draft of R1-S10 open and edited with `go` in the left text of pair 1, at 1280 CSS px and in two runs at 360 CSS px
- **WHEN** the teacher presses "Discard", and then "Discard changes"
- **THEN** "Discard changes?" is asked first (web-content-items R17-S2), and after "Discard changes" focus is on the part's "Add item" and the part holds no item: at 1280 CSS px the draft row is gone, at 360 CSS px the outline is shown (R17-S7) with no draft row
- **AND** no `POST` and no other request of the item was sent during the run

### Requirement: R2 Errors: the check before Save and the backend 400 at the row's input

The Editor's check (web-content-items R7-S15) SHALL stop Save, before any request, on fewer than 2 pairs, a blank left or right text and a repeated left or right text. One mapper turns its errors and a backend 400 at `payload.pairs` and `payload.extraRights` (R7) paths into one message under its input, or under the Add row of its list. The first marked input takes focus. The limits of 100 (left) and 500 (right) characters and of 25 pairs are the backend's.

#### Scenario: web-item-matching/R2-S1 Blank sides stop the Save, with a message under each blank input
- **GIVEN** the untouched draft of R1-S10 (two empty pairs), UI language `en`, in a second run the first Save of a draft with pair 1 `{"", "x"}` and pair 2 `{"   ", "y"}` (spaces), in a third run a saved item with unsaved changes whose pairs are `{"a", "b"}` and `{"c", "\t"}` (a tab), in a fourth run the first draft with the UI language `ru`, and in a fifth run the first Save of a draft with pair 1 `{U+001F, "x"}` (the unit separator alone, a whitespace character of `Character.isWhitespace`) and pair 2 `{"y", "z"}` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH`, no `POST`), and the check returns in the first run `payload.pairs[0].left`, `payload.pairs[0].right`, `payload.pairs[1].left` and `payload.pairs[1].right`, each `["REQUIRED"]`; in the second run `payload.pairs[0].left` and `payload.pairs[1].left`; in the third run `payload.pairs[1].right`; in the fifth run `payload.pairs[0].left` `["REQUIRED"]` and nothing for pair 2
- **AND** each such input is marked `aria-invalid="true"` with the danger border, described by its own message under it with the alert icon and no `role="alert"`: "Enter the left item." under a left input and "Enter the right item." under a right input (Russian «Введите левый элемент.» and «Введите правый элемент.»), and only that input carries a message
- **AND** focus is on the first marked input in document order (the left input of pair 1 in the first run), no footer banner is shown since as many inputs are marked as there are payload keys, the typed texts stay, "Save" is enabled with its idle label and the note keeps its text ("Unsaved changes", for a draft "Not saved yet")
- **AND** Enter pressed in an input of a row submits the editor form as it does in the Title field (web-content-items R7-S12): the same check runs and the same messages show, and no request is sent

#### Scenario: web-item-matching/R2-S2 A repeat on the same side is marked at the later row, and a value with its own error is not compared
- **GIVEN** a matching item with unsaved changes, UI language `en` and in further runs `ru`, and one run for each of the pair lists (each pair written as {left, right}): (a) `[{go, идти}, {walk, ходить}, {go, ехать}]`; (b) `[{go, идти}, {walk, идти}]`; (c) `[{go, идти}, {go, идти}]`; (d) `[{a, x}, {a, y}, {a, z}]`; (e) `[{a, x}, {"", y}, {"", z}]`; (f) `[{go, a}, {go, ""}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, and the check returns `payload.pairs[2].left` `["INVALID_FORMAT"]` for (a), `payload.pairs[1].right` for (b), `payload.pairs[1].left` and `payload.pairs[1].right` for (c), `payload.pairs[1].left` and `payload.pairs[2].left` for (d), `payload.pairs[1].left` and `payload.pairs[2].left` each `["REQUIRED"]` and no `INVALID_FORMAT` for (e), and `payload.pairs[1].left` `["INVALID_FORMAT"]` with `payload.pairs[1].right` `["REQUIRED"]` for (f)
- **AND** the messages are "This left item repeats an earlier one. Each left item must differ." and "This right item repeats an earlier one. Each right item must differ." (Russian «Этот левый элемент уже есть выше. Левые элементы не должны повторяться.» and «Этот правый элемент уже есть выше. Правые элементы не должны повторяться.»), each under the later of the two inputs only, never under the earlier one
- **AND** a left and a right are compared separately, so a repeat is only ever a repeat on its own side, and a value with its own error (blank, or longer than its side's limit, 100 UTF-16 code units for a left and 500 for a right) is neither compared nor kept for a later comparison

#### Scenario: web-item-matching/R2-S3 Only an exact repeat is a repeat, a left may equal a right, and a no-break space, a figure space and a byte-order mark are not blank
- **GIVEN** a matching item with unsaved changes, UI language `en`, and one run for each of the pair lists (each pair written as {left, right}): (a) `[{Go, ёлка}, {go, елка}, {" go", Ёлка}, {"go ", "Ёлка "}]`; (b) `[{go, went}, {went, go}]`; (c) `[{no, no}, {ok, ok}]`; (d) `[{" ", a}, {b, c}]`; (e) the "e" followed by U+0301 and the composed "é" (U+00E9) as two lefts with the rights `e1` and `e2`; (f) `[{U+2007, a}, {U+FEFF, b}, {U+202F, c}]` (a figure space, a byte-order mark and a narrow no-break space, each alone as a left) (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in every run the check finds nothing, since the comparison is exact and made on the text as typed (no trim, no case fold, no normalisation, "ё" and "е" different), the blank test is that of `String.isBlank` (every character is whitespace as `Character.isWhitespace` reads it: U+001F is, while U+00A0, U+2007, U+202F and U+FEFF are not, so each of those alone is not blank, in (d) and (f)), and a left that equals a right is allowed
- **AND** one `PATCH` is sent with the pairs exactly as typed, the answer 200 gives the note "Saved", and no message is shown

#### Scenario: web-item-matching/R2-S4 Fewer than two pairs stop the Save with a message under the Add row and the banner
- **GIVEN** a matching item whose stored payload (a stubbed `GET`, a state the editor's own buttons never produce) has one pair `{"a", "b"}`, in a second run `{"pairs": []}`, UI language `en`, and in a third run the first with `ru`, with an unsaved change made in the Title field (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the check returns the one key `payload.pairs` `["TOO_SHORT"]` in the first run and `["REQUIRED"]` in the second, and the pair rules are not run (the pair is not checked for a blank or a repeat while the count is wrong, as the backend does)
- **AND** under the "Add pair" row, outside any input, the list shows "Add at least 2 pairs." (Russian «Добавьте не меньше 2 пар.») with the alert icon and no `role="alert"`, no input is marked, and so the footer banner "Some of the entered values are not valid." with `role="alert"` is shown (web-content-items R7-S13), with focus on "Save"
- **AND** "Add pair" stays usable, so the teacher adds a pair and presses "Save" again: the list and the banner are gone before the check runs again (R2-S8)

#### Scenario: web-item-matching/R2-S5 A backend 400 is mapped to the row's input and a message
- **GIVEN** a matching item with the pairs `{"a", "b"}`, `{"c", "d"}` and `{"e", "f"}` and unsaved changes, a component test with the `PATCH` answered by a stubbed 400 `VALIDATION_FAILED` with one error in turn (a state the client's own check never lets through, except where scenario R2-S6 says it comes from the real backend), UI language `en`, and each again in `ru`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered with one error of those named below, one run for each
- **THEN** `payload.pairs[1].left` `REQUIRED` shows "Enter the left item." under the left input of pair 2, `payload.pairs[2].right` `REQUIRED` shows "Enter the right item." under the right input of pair 3, `payload.pairs[0].left` `TOO_LONG` shows "The left item is longer than 100 characters. Shorten it." and `payload.pairs[0].right` `TOO_LONG` shows "The right item is longer than 500 characters. Shorten it." (Russian «Левый элемент длиннее 100 символов. Сократите его.» and «Правый элемент длиннее 500 символов. Сократите его.»), and `payload.pairs[1].left` and `.right` `INVALID_FORMAT` show the two repeat messages of R2-S2
- **AND** `payload.pairs` `TOO_LONG` shows "Use at most 25 pairs." (Russian «Допускается не больше 25 пар.») and `payload.pairs` `REQUIRED` and `TOO_SHORT` show "Add at least 2 pairs." under the "Add pair" row, as R2-S4 says, and the footer banner is added as R2-S4 says (no input marked)
- **AND** `payload.pairs[1]` `REQUIRED` (a null pair) and `INVALID_TYPE` show the generic message `fieldErrors.<code>` (the text of the bundle keys `fieldErrors.REQUIRED` and `fieldErrors.INVALID_TYPE`, read through the key and not hard-coded; today "Fill this in." and "This value is not valid. Check it." as an example only) under the left input of pair 2, `payload.pairs[1].right` `INVALID_TYPE` shows `fieldErrors.INVALID_TYPE` under that right input, and `payload.pairs` `INVALID_TYPE` shows it under the "Add pair" row; a code with no message of its own at a known path always falls back to `fieldErrors.<code>`
- **AND** in every run the typed texts stay, the row of the key is found from the payload the Editor snapshotted when the check ran at the Save press, and the input of the message is marked and, when it is the first marked one, focused

#### Scenario: web-item-matching/R2-S6 A limit the client does not check comes back from the real backend
- **GIVEN** the real backend, the draft of R1-S10 open, UI language `en`, one run for each of three fillings: pair 1 with a left of 101 letters "a" and the right "x", pair 2 `{"b", "y"}`; the two pairs with the same left of 101 letters "a" and the rights "x" and "y"; pair 1 with a right of 501 letters "я" (Cyrillic) and the left "a", pair 2 `{"b", "y"}`; each run on `desktop-chromium` (1280 CSS px), `phone-chrome` and `phone-safari` (360 CSS px)
- **WHEN** the teacher presses "Save"
- **THEN** the check finds no error (the client shows no length message, an over-long text is compared for no repeat, so two equal over-long values are not a repeat, and the inputs have no `maxlength`, so all 101 letters, 501 in the third run, are in the input) and one `POST` is sent, and the answer 400 `VALIDATION_FAILED` gives `payload.pairs[0].left` `TOO_LONG` in the first run, `payload.pairs[0].left` and `payload.pairs[1].left` `TOO_LONG` and no `INVALID_FORMAT` in the second, and `payload.pairs[0].right` `TOO_LONG` in the third
- **AND** the message "The left item is longer than 100 characters. Shorten it." (in the third run "The right item is longer than 500 characters. Shorten it.") shows under the input of its row, which is marked and focused, no row with an id is added, the typed text stays, and no footer banner is shown
- **AND** at 360 CSS px the page has no horizontal scroll, the message wraps inside its row, and the focused input is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-matching/R2-S7 The check and a 400 read the same
- **GIVEN** the Editor of R1-S2 over the pairs `{"a", "b"}` and `{"a", "c"}` with unsaved changes, UI language `en` (a component test)
- **WHEN** the teacher presses "Save" and the check returns `payload.pairs[1].left` `["INVALID_FORMAT"]`, and in a second run the Editor is given the same `errors` object through its prop as a stubbed 400 would deliver it
- **THEN** both runs show the one message "This left item repeats an earlier one. Each left item must differ." under the left input of pair 2: the mapper reads only the `errors` prop and the snapshot, so the same keys and codes give the same messages
- **AND** a code with no message of its own at a path (for example `INVALID_TYPE` at `payload.pairs[1].left`) falls back to `fieldErrors.<code>` (the text of the key `fieldErrors.INVALID_TYPE`, asserted through the key; today "This value is not valid. Check it." as an example only) under that input

#### Scenario: web-item-matching/R2-S8 A message goes with its row, stays while the teacher types and is gone at the next Save
- **GIVEN** a matching item with the pairs `{"a", "b"}`, `{"c", ""}` and `{"", "f"}` and unsaved changes, and the Save pressed once (the check returns `payload.pairs[1].right` and `payload.pairs[2].left`, each `["REQUIRED"]`)
- **WHEN** the teacher presses "Up: Pair 3", then types "x" into the marked left input of the row now second, then presses "Remove pair: c" (the third row, which holds the right message and whose left text is "c"), then presses "Add pair", and then presses "Save" again
- **THEN** after "Up: Pair 3" the message "Enter the left item." stands under the left input of the row that moved to position 2, and "Enter the right item." under the right input of the row now third: each message and each mark moved with its row (the Editor keeps a stable local id for each row and maps the paths to it when the errors arrive), and the numbers in the input names follow the position
- **AND** typing keeps the message and the mark (the list is built once when the errors arrive, from the snapshot of the Save press, and is not a live check); the removal takes the removed row's message away with it and leaves the other message under its own input; the added row has none
- **AND** when the next Save starts the Editor receives `errors` `{}`, so every message and mark is gone before the check runs, and comes back only if the check or the backend finds an error again; an input with no message shown has no `aria-invalid`, and no message has `role="alert"` or is a live region

#### Scenario: web-item-matching/R2-S9 An error the Editor cannot place falls back to the banner
- **GIVEN** an item with unsaved changes and the pairs `{"a", "b"}`, `{"c", "d"}`, and the `PATCH` answered (a stubbed response) 400 `VALIDATION_FAILED` with `[{"field": "payload.pairs[9].left", "code": "REQUIRED"}]` in the first run (a pair index the sent payload does not have), with `[{"field": "payload.pairs[0].extra", "code": "UNKNOWN_FIELD"}]` in the second, with `[{"field": "payload", "code": "INVALID_FORMAT"}]` (a NUL or a lone surrogate) in the third, and with `[{"field": "payload.pairs[0].left", "code": "REQUIRED"}, {"field": "payload.pairs[0]", "code": "REQUIRED"}]` (two keys for one input) in the fourth (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first three runs the Editor shows no message for the key, no input is marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as web-content-items R7-S13 says
- **AND** in the fourth run one input is marked for two keys and the banner is added beside its message (web-content-items R7-S14: fewer marked inputs than keys), focus on that input, the redundancy accepted as for the list choice

#### Scenario: web-item-matching/R2-S10 Twenty-five blank pairs keep the footer reachable
- **GIVEN** a matching draft brought to 25 empty pairs by "Add pair", at 1280 CSS px and at 360 CSS px, against the real backend (the check stops the Save, so no request is made), UI language `en`
- **WHEN** the teacher presses "Save"
- **THEN** 50 messages stand under the 50 inputs (25 "Enter the left item." and 25 "Enter the right item."), no banner is shown (50 keys, 50 marked inputs), focus is on the left input of pair 1, and no request is sent
- **AND** the page has no horizontal scroll at 360 CSS px, and "Save" stays reachable: the sticky footer keeps its place and the focused input is not hidden under it or under the tab bar (WCAG 2.4.11)

#### Scenario: web-item-matching/R2-S11 A 400 that arrives after a row was moved or removed during the Save is mapped by the row ids of the Save press
- **GIVEN** a matching item with the pairs `{"a", "b"}`, `{"c", "d"}` and `{"e", "f"}` and unsaved changes, UI language `en`, a component test whose `PATCH` is held until released (a stubbed answer)
- **WHEN** the teacher presses "Save" (the check passes and the `PATCH` is sent, held), then while it is in flight presses "Remove pair: c" and then "Down: Pair 1" (the rows now read e, a), and then the `PATCH` is answered 400 `VALIDATION_FAILED` with `payload.pairs[1].left` `REQUIRED` and `payload.pairs[0].right` `REQUIRED`
- **THEN** the message "Enter the right item." stands under the right input of the row "a", which now is the second row: the key `payload.pairs[0].right` is read against the snapshot of the Save press (rows a, c, e by their ids) and finds the row "a" by its id, so the moved row keeps its message; that input is marked and focused
- **AND** the key `payload.pairs[1].left` belongs to the row "c", which the teacher removed in flight: its message goes with the row and nothing is shown for it, so one input is marked for two keys and the footer banner "Some of the entered values are not valid." is shown beside the message (the count rule of web-content-items R7-S14)
- **AND** the typed texts and the moved and removed rows stay as the teacher left them, "Add pair", "Remove pair", "Up" and "Down" stay enabled while the `PATCH` is in flight (decision D20), and no second request is sent

### Requirement: R3 The interactive view: select an item, then its match

The `View` of `matching` SHALL show the student's shape `{left, right}` as two lists of native buttons, "Items" and "Matches". A press selects an item, a press on an item of the other list pairs the two (one number on both), and a press on a paired item undoes its pair. Without `onAnswer` it keeps its own state, with no request and no result. The lists stack when the View is under 28rem wide. `project` shuffles the rights and drops the pairing.

#### Scenario: web-item-matching/R3-S1 The view shows two lists of buttons, the instruction and the headings
- **GIVEN** a matching content `{"left": ["apple", "dog", "house"], "right": ["дом", "яблоко", "собака"]}` (a component test of the `View`), UI language `en`, content language `en`, in a second run the UI language `ru` with the content `{"left": ["Москва", "Париж"], "right": ["France", "Russia"]}`, and in a third run the items `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` in both lists
- **WHEN** the `View` is shown with no `answer`, `onAnswer`, `disabled` or `errors` prop
- **THEN** a muted `--text-small` line, not a live region, reads "Select an item, then select its match. Select a paired item to undo the pair." (Russian «Выберите элемент, затем его пару. Чтобы отменить пару, выберите элемент из пары.»), and under it two lists headed "Items" and "Matches" («Элементы» and «Соответствия»), each heading a level-4 heading (`h4`: the preview box's heading and the item's title on the student and lesson preview pages are level 3), each list named by its heading, in that order
- **AND** the first list holds a native `<button type="button">` for each left item in the stored order and the second for each right item in the given order (not sorted and not re-shuffled by the `View`), each in the reading size, carrying the content language as `lang`, with `aria-pressed="false"` and no key handler of the page
- **AND** in the third run each text is shown literally: the text nodes hold the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`, and the markup has no `b`, `strong`, `a` or formula element made from them
- **AND** no text of the DOM tells which right item belongs to which left one: no pair index, no `data-*` attribute, no number before a pair is made

#### Scenario: web-item-matching/R3-S2 A press on an item and then on one of the other list makes a pair with the same number on both
- **GIVEN** the `View` of R3-S1, UI language `en`, in the preview box of a selected matching item (a component test)
- **WHEN** the teacher presses "apple", then "яблоко", then "собака", then "dog", then "house", then "дом"
- **THEN** after "apple" it has `aria-pressed="true"` and the live status reads "Selected: apple. Select its match."; after "яблоко" the pair is made: "apple" and "яблоко" each show the badge "1", carry no `aria-pressed`, have the accessible names "apple, pair 1" and "яблоко, pair 1" (Russian «, пара 1»), and the status reads "Pair 1: apple and яблоко."
- **AND** "собака" then "dog" make the pair "2" the same way (a pick on the right list first is allowed), the status reading "Pair 2: dog and собака.", and when the last pair is made ("house" then "дом") the status adds "All items are paired." (Russian «Все элементы объединены в пары.»)
- **AND** focus stays on the button that was pressed (nothing moves or unmounts), no request is sent, no result or mark is shown, there is no check button, the note and the draft do not change, and the badges are neutral (never the success or danger colours)

#### Scenario: web-item-matching/R3-S3 The pending pick moves to another item of its list and is cleared by pressing it again
- **GIVEN** the `View` of R3-S1, with the pair "apple" and "яблоко" made (a component test)
- **WHEN** the teacher presses "dog", then "house" (both in the first list), then "house" again, then "собака" and "dog"
- **THEN** after "dog" it is the pending pick (`aria-pressed="true"`), after "house" the pick has moved there ("dog" has `aria-pressed="false"`, "house" `true`, and the status reads "Selected: house. Select its match."), and after the second press of "house" no item is pending and the status is unchanged
- **AND** a pair is made only between an item of the pending pick's list and an item of the other list, "собака" with "dog" being a new pair 2, and a press on an unpaired item never changes a pair that exists

#### Scenario: web-item-matching/R3-S4 A press on a paired item undoes its pair, and the next pair takes the lowest free number
- **GIVEN** the `View` of R3-S1 with the pairs "apple" and "яблоко" (1), "dog" and "собака" (2) made, and "house" pending (a component test)
- **WHEN** the teacher presses "apple" (a paired item), then "дом", and then presses "яблоко" and "apple"
- **THEN** the press on "apple" undoes pair 1: both items lose the badge and the accessible suffix and become unpaired items (`aria-pressed="false"`), the status reads "Pair 1 removed." (Russian «Пара 1 отменена.»), pair 2 keeps its number, and the pending pick "house" stays pending
- **AND** "дом" then pairs with the pending "house" as the lowest free number, "1" (the status "Pair 1: house and дом."), and "яблоко" then "apple" make a pair "3": re-pairing a released item takes two presses
- **AND** a press on a paired item never selects it or pairs it with another item, so a paired item cannot be taken over by a press on an item of the other list

#### Scenario: web-item-matching/R3-S5 `project` gives the student's shape with a stable shuffled right list, never in the stored order
- **GIVEN** the `matching` entry (a unit test) and the payload `{"pairs": [{"left": "apple", "right": "яблоко"}, {"left": "dog", "right": "собака"}, {"left": "house", "right": "дом"}, {"left": "tree", "right": "дерево"}]}`, the same pairs in another order, the same lefts with the rights assigned differently, and the payloads `null`, `{"pairs": "x"}`, pairs holding a `null`, a pair with a blank or a non-string side, and a repeated left or right
- **WHEN** `project` is called with each, twice with the first
- **THEN** the first result is an object with exactly the keys `left`, equal to `["apple", "dog", "house", "tree"]`, and `right`, a permutation of the four rights that is not equal to their stored order `["яблоко", "собака", "дом", "дерево"]`, the same in both calls; its JSON holds no key `pairs`, no index and no other key
- **AND** the shuffle of the rights is a function of the sets of lefts and rights alone (the same texts give the same shuffled order whatever the pairs' order or assignment), and when that order would equal the stored order of the rights it is rotated by one position, so the result is the shuffled order or its rotation and the same pairs in another order can give either (the test builds a payload whose stored order is the shuffled order of its own texts and sees the rotation)
- **AND** a pair with a blank or a non-string side, a `null` pair, and a pair whose left or right repeats an earlier one on its side are left out of the result, and `null`, a non-array `pairs` and a payload with no pair left give `{"left": [], "right": []}` without throwing
- **AND** with one complete pair the result holds that pair's two texts, since there is nothing to shuffle

#### Scenario: web-item-matching/R3-S6 The lists stack when the View is narrow and sit side by side when it is wide
- **GIVEN** a matching item with four pairs of which one pair has a left and a right of 100 letters (one with no space) in the preview, at 360 CSS px, at 1280 CSS px in the single-column editor, at 1600 CSS px on `desktop-chromium` only in the two-column editor with the tree shown (its preview column is about 396 CSS px wide), and on the lesson preview page at 1280 CSS px (a browser test), the issue's "stacked under 40rem" being read as "stacked on a phone"
- **WHEN** the `View` is shown
- **THEN** at 360 CSS px the two lists are stacked, "Items" above "Matches", each item as wide as the box, and at 1600 CSS px in the narrow preview column of the two-column editor (a View root narrower than 28rem, on a wide screen) the lists are stacked as well, which a viewport query would not do
- **AND** at 1280 CSS px in the single-column editor and in the reading column of the lesson preview page the two lists stand side by side in equal columns with a `--space-section` gap; the switch is a container query on the View's own width (28rem, tuned in the shots), not a viewport query
- **AND** in every case each item is at least `--control-height` high, its text wraps anywhere and is never clamped, the lists have no horizontal scroll, the page has none at 360 CSS px, the items are `--space-inline` apart, and a focused item is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-matching/R3-S7 The look of an item: idle, hover, selected, paired and focused
- **GIVEN** the `View` of R3-S1 in the preview at 1280 CSS px, with one pair made, one item pending and one item unpaired (a browser test with computed styles)
- **WHEN** the items are measured, one is hovered with a pointer and one is focused with the keyboard
- **THEN** an idle item has the `--color-surface` fill, a `--border-width` `--color-control-border` border, the radius `--radius`, `--text-reading`, the text colour `--color-text`, `text-align: start`, and `touch-action: manipulation`
- **AND** the pending item has the `--color-accent-subtle` fill and a `--border-width-strong` `--color-accent` border with the padding reduced by one border width (the text does not move), and no 3px bar; the paired items keep the idle look and carry the neutral badge (`--text-small`, weight 600, tabular figures, `--radius`)
- **AND** under a pointer the border is `--color-text-muted` (only under `@media (hover: hover)`), the keyboard focus shows the global focus ring on top of any of these looks, and the changes of fill and border colour are not animated under `prefers-reduced-motion`

#### Scenario: web-item-matching/R3-S8 Keyboard order, native keys and the announcements
- **GIVEN** the item of R3-S1 in the editor at 1280 CSS px, and in a second run at 360 CSS px, in `en` and in `ru`
- **WHEN** the teacher tabs from the Title field, and then presses Enter on one item and Space on another
- **THEN** the order is the Title field, the editor's rows (row by row: the left input, the right input, "Up", "Down" and "Remove pair", the disabled ones skipped), "Add pair", "Add extra item", "Save", "Discard" when enabled, then the items of the first list in stored order and then those of the second list, which is also the visual order stacked and side by side, and each item is one tab stop
- **AND** Enter and Space on a button act as a press (the native button's own behaviour, with no key handler of the page), and Escape does nothing of the page's: no dialog, no request, no submit, since the preview is outside the editor form
- **AND** the `View` has exactly one visually hidden polite live region, inside it and outside the lists, which holds the messages of R3-S2 to R3-S4 in the UI language with the item texts in the content language, and each message is announced once

### Requirement: R4 The preview, the lesson preview, the student page and the outline row

The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, and the pairs are lost on Discard, on "Load saved version" and on another item. On the student page the `View` sits in the answer frame, with "Send" (R5, R6), over the backend's `{left, right}`. `outlineText` SHALL return the first pair as "left - right", which the row shows wrapped and never clamped.

#### Scenario: web-item-matching/R4-S1 The preview follows the typed pairs and keeps the pairs by left index
- **GIVEN** a selected matching item with the pairs `{"apple", "яблоко"}`, `{"dog", "собака"}` and `{"house", "дом"}`, in the editor at 80rem and wider (a component test, the preview delay passed), with the pair "apple" and "яблоко" made in the preview
- **WHEN** the teacher types "s" at the end of the left text of pair 1, and in further runs changes the right text "яблоко" to "яблоки", adds a pair at the end and fills it with "fish" and "рыба", presses "Down: Pair 1", and clears the left text of pair 3
- **THEN** after the preview delay the preview shows the lists of the current pairs; in the first run the pair stays (it is kept by the left's index and the right's value) and the left item reads "apples"
- **AND** in the second run the right value "яблоко" is no longer in the lists, so the pair is dropped and the others stay; in the third run the new pair appears as an unpaired item and the pair stays; in the fourth run the pair stays with the left index 0, now "dog" (a pick follows its index, as the list choice's picks follow their gap's, preview only); in the fifth run the pair with a blank side is left out of the lists and the others stay
- **AND** the order of the right list is the shuffle of `project` of the current texts, so it can change while the teacher types or moves a row (the shuffle follows the texts, and the rotation follows the stored order of the rights), and a pair is never kept for a right text that no longer exists; a pending pick whose item no longer exists is dropped too

#### Scenario: web-item-matching/R4-S2 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected matching item whose pairs are `{"", ""}` and `{"", ""}` (the texts cleared by the teacher), in a second run one complete pair and one pair with a blank right, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box, the second shows the one complete pair as two unpaired items, and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a pair made, the pair is cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another matching item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-matching/R4-S3 `outlineText` gives the first pair as "left - right" and never throws
- **GIVEN** the `matching` entry (a unit test), and the payloads: pairs `{"apple", "яблоко"}`, `{"dog", "собака"}`; `{"", "x"}` first; `{"a", ""}` first; `{"", ""}` first; `{"pairs": []}`; `null`; `{"pairs": "x"}`; `{"pairs": [null, {"left": "go", "right": "идти"}]}`; `{"pairs": [{"left": 5, "right": "b"}]}`; and a pair whose left is "line one", a newline and "line two" with the right "r"
- **WHEN** `outlineText` is called with each
- **THEN** the results are "apple - яблоко", "x" (only the non-blank side, with no separator), "a", "", "", "", "", "go - идти" (a `null` pair is skipped), "b" (a non-string side counts as blank), and "line one - r" (the first non-blank line of each side)
- **AND** the separator is a space, an ASCII hyphen and a space, the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-item-matching/R4-S4 The row shows the icon, the short name and the pair, wrapped
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a matching item whose first pair is `{"apple", "a fruit that grows on trees in orchards and gardens all over the temperate world"}`, at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the first pair `{"яблоко", "плод яблони, который растёт в садах и огородах по всей стране"}`
- **WHEN** the teacher opens the lesson page, and chooses the matching row
- **THEN** the row has the muted icon `tMatching` and the short name "Match" (Russian «Пары») in the type column, which fits `--type-label-width` (3rem; 5.5rem in Russian) without breaking the word, and the text "apple - a fruit that grows on trees in orchards and gardens all over the temperate world" wrapped on as many lines as it needs, never clamped
- **AND** the accessible name of the row is "Match, " followed by the whole text of the row, and the selected row is marked as the other rows are, the editor heading of the item is "Matching" («Соответствие»), and the page has no horizontal scroll at 360 CSS px
- **AND** the picker shows the group "Order and match" («Порядок и соответствие») with the entry "Matching" in it, the group's other entries being those of web-content-items R2-S2

#### Scenario: web-item-matching/R4-S5 The lesson preview page shows the lists and sends nothing
- **GIVEN** a lesson with a matching item of three pairs, a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher makes two pairs and undoes one
- **THEN** the item shows its title when it has one and the instruction line, the lists "Items" and "Matches" in the reading column (side by side at 1280 CSS px, stacked at 360 CSS px, R3-S6), the left items in the stored order, and the pairs as the badges of R3-S2
- **AND** no request is sent for the presses, nothing but the hidden status of R3-S8 is announced, there is no form and no button of the item besides the item buttons, and the DOM holds no pair index and no `data-*` attribute that tells which right item belongs to which left one

#### Scenario: web-item-matching/R4-S6 A student sees the answer form with the two lists and Send
- **GIVEN** the application's registry and a student's lesson page holding a matching item (its `content` the student's shape `{"left": [...], "right": [...]}` as the backend gives it, the right list in its own order), a theory item and an item of an unregistered type, in a component test over a stubbed lesson, in `en` and in `ru`
- **WHEN** the page is shown and the student makes a pair
- **THEN** the matching item is one form holding its two lists with the right items in exactly the order received (the `View` does not shuffle them again) and one "Send" button (web-student-content R4-S1), since its entry has an `AnswerResult`; the pair is shown with its badge, and no request is sent for the pair alone
- **AND** the preview boxes and the lesson preview page keep their local `View` with no Send (R4-S5); the unregistered item keeps its muted line and the theory item is shown as usual

### Requirement: R5 The student sends a matching answer

On the student page the `View` of `matching` SHALL be controlled by the answer frame (`answer`, `onAnswer`, `disabled`, `errors`) over `(string | null)[]`: per left item the right text paired with it, `null` if unpaired. "Send" sends `{answer: value}` once every left item is paired; else each unpaired left item is marked with its message and the first takes focus, with no request. A 400 at `answer[i]` shows at left item `i`.

#### Scenario: web-item-matching/R5-S1 The controlled View shows the answer by right text and reports the fitted array
- **GIVEN** the `View` of the content `{"left": ["apple", "dog", "house"], "right": ["дом", "яблоко", "собака"]}` (a component test), with `answer` `["яблоко", null, "дом"]`, `onAnswer`, `disabled` false and `errors` `{}`, UI language `en`, in a second run `ru`
- **WHEN** it is shown, the student presses "dog" and then "собака", and then `disabled` becomes true; in a further run the student presses "dog" (a pending pick) and then `disabled` becomes true
- **THEN** "apple" and "яблоко" show the badge "1", "house" and "дом" the badge "2", and "dog" and "собака" are unpaired, from `answer` alone (the View keeps no pairs of its own: with `answer` static the pair "dog" and "собака" calls `onAnswer` with `["яблоко", "собака", "дом"]`, a right text and never an index, and the View keeps showing `answer` until the parent changes it); the stored `answer` of this run already fits, so the View makes no `onAnswer` call on mount
- **AND** with `disabled` every item button is natively disabled, and in the further run the pending "dog" is natively disabled too and keeps `aria-pressed="true"` (the component run proves the attribute; the disabled opacity and the accent fill are separate rules that no scenario couples), the one place a pick is proven to survive `disabled`, since a Send that passes `check` never has a pending pick (every left item paired means every right item paired)
- **AND** `answer` missing, `[]` or `["яблоко"]` shows the items it does not cover as unpaired, `["яблоко", null, "дом", "x"]` ignores the extra, and a text that is not among the right items, not a string, or repeated by a later left item (`["яблоко", "яблоко", null]`) leaves that left item unpaired; the View reports the fitted array of one value per left item, `null` where nothing is paired, through `onAnswer` when it mounts and when the left count changes, and only when `answer` does not already fit (a stored answer that fits causes no call and no extra render), so a first Send never posts `{answer: undefined}`
- **AND** without `onAnswer` it keeps its own state as R3-S2 says, whatever the other props, the markup holds no `correct`, and a press never calls a request

#### Scenario: web-item-matching/R5-S2 Send sends the right text of each left item in the left order
- **GIVEN** a lesson with a matching item of the content of R5-S1 and the student has paired "apple" with "яблоко", "dog" with "собака" and "house" with "дом", in the order house, apple, dog (a component test over stubbed requests, and Playwright against the real backend)
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": ["яблоко", "собака", "дом"]}` (the entry has no `answerBody`, the default is used; the order is the left order of the student view, never the order of the presses and never an index)
- **AND** the page sends nothing else for another item, the 200 is followed by one `GET .../answers`, and with the real backend the answer is stored and read back as the same array
- **AND** Tab visits the left items in their order ("Items"), then the right items ("Matches"), then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send"), and no message, row or live region is a tab stop
- **AND** Enter and Space on an item act as a press and never send the form (the items are `type="button"` with no key handler), and only the "Send" button does

#### Scenario: web-item-matching/R5-S3 Unpaired left items stop the send and every one is marked
- **GIVEN** a matching item of the content of R6-S5 (the left items "apple", "dog", "house", "tree" and the right items "дерево", "дом", "собака", "яблоко"), "apple" paired with "яблоко" and "dog", "house" and "tree" unpaired, one right item pending, a log of every request, UI language `en`, in a second run `ru`, and in a third run no item paired and "dog" (a left item) pending (a component test; the border in a browser test); the `check` of the entry in a unit test with the content of R5-S1 over `["яблоко", null, "дом"]`, over `["яблоко", "x", "дом"]` (a text that is not among the right items), over `["яблоко", "яблоко", "дом"]` (a repeated text) and over `["яблоко", "собака", "дом"]`
- **WHEN** the student presses "Send" from the keyboard (Tab to it, then Space; with a mouse click the border and the messages carry the state, and no focus ring is drawn)
- **THEN** no request is sent, "dog", "house" and "tree" each have `aria-invalid="true"`, the strong danger border (`--border-width-strong`, `--color-danger-text`, the padding reduced by one border width so the text does not move) and `aria-describedby` naming a message under the item (inside its list entry): "Pair this item." (Russian «Выберите пару для этого элемента.», no number prefix), with the alert icon and no `role="alert"`; "apple" is not marked
- **AND** focus is on "dog", the first unpaired left item in document order, with its focus ring, "Send" stays enabled with its label, no banner is shown, the live regions are not written, and the pairs and the pending pick stay as they were (the pick is not part of the answer)
- **AND** the third run marks all four items, and "dog", which is marked and also pending, keeps the accent-subtle fill and `aria-pressed="true"` and takes the danger border (no change of padding or size)
- **AND** under a hover (`@media (hover: hover)`, a browser test with computed styles) a marked item keeps its danger border, and an unmarked item keeps the hover border of R3-S7: the rule for a marked item outranks the hover rule `.item:not([aria-pressed='true']):hover` of the stylesheet
- **AND** in the browser test with computed styles the distance from the bottom of a message to the top of the next item in its list is `--space-group` in total (it replaces the list's `--space-inline` gap for that item and is not added to it), and the message stands `--space-inline` below its button, so the next item reads as the next group
- **AND** `check` returns `REQUIRED` for the index of a `null`, of a text that is not among `content.right` and of a text that repeats an earlier unit's (the later unit), and nothing for the last array, with the same message "Pair this item." for all of them, so that no body is sent that the backend would refuse at `answer[i]`

#### Scenario: web-item-matching/R5-S4 A change of an item's pair clears its mark only, and the next send checks everything again
- **GIVEN** the item of R5-S3 after a failed send, with "dog", "house" and "tree" marked
- **WHEN** the student pairs "dog" with "собака", then presses "house" (it becomes the pending pick), and then presses "Send" with "house" and "tree" still unpaired
- **THEN** after the pair "dog" has no `aria-invalid`, no `aria-describedby`, no strong danger border and no message, while "house" and "tree" stay marked with their messages; making "house" pending does not clear its mark; no request is sent by the presses
- **AND** the second send finds "house" and "tree" unpaired, sends nothing, marks both again and moves focus to "house"; pairing "house" with "дом" and "tree" with "дерево" and a third send then sends the right text of each left item in the left order, `{"answer": ["яблоко", "собака", "дом", "дерево"]}`
- **AND** a pair made and then undone ("dog" paired, then pressed again) marks "dog" again at the next send, also when `check` or a 400 repeats the same codes: the View resets its record of changed items when it receives a new `errors` value (its identity, not different content) in the render that receives it, not in an effect, so the first commit after the check already draws the marked item, focus goes to it, and no banner "The answer could not be sent. Try again." is shown
- **AND** the same holds for a message that came from a 400 (R5-S6): it goes as soon as the pair of its item changes
- **AND** in the first run of R5-S6 (every left item paired: "apple" with "яблоко", "dog" with "собака", "house" with "дом"), where "apple" is marked, pressing "яблоко" (its right partner) undoes the pair, so "apple" is unpaired and loses its mark, its message and its badge, while the other marked items stay marked

#### Scenario: web-item-matching/R5-S5 While busy or held the items are disabled and focus comes back
- **GIVEN** a matching item with every left item paired, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held, and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Send", and in the first runs a second submit of the form is dispatched in code while the first is in flight
- **THEN** every item button of both lists is natively disabled with `--opacity-disabled` and `cursor: not-allowed` and no change of border under a hover (the rule for a disabled item outranks the hover rule of the stylesheet; a browser test with computed styles), each keeps its badge and a paired item has no `aria-pressed` attribute, as before, "Send" reads "Sending…" (Russian «Отправка…») with its width kept (web-student-content R4-S5), and one `PUT` only is sent
- **AND** Tab skips the disabled items, and after the re-read the items are enabled again with the same badges, and focus is on "Send" when it had it at the send, and on the item that had it when the submit came from an item (the frame restores it once the item is enabled); the third run shows every item and "Send" natively disabled and a press sends nothing
- **AND** an item pressed while the item shows its result is enabled and editable (R6-S3)

#### Scenario: web-item-matching/R5-S6 A 400 at a left item is shown at that item, a 400 at the answer is the changed item
- **GIVEN** a matching item of the content of R5-S1 with every left item paired ("apple" with "яблоко", "dog" with "собака", "house" with "дом") and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[2]", "code": "INVALID_TYPE"}]` (a component test; with the real backend, the teacher having reworded a right text that the student had paired after the page loaded, which the backend answers with INVALID_FORMAT at that `answer[i]`), in a second run `[{"field": "answer[1]", "code": "TOO_LONG"}]`, in a third run `[{"field": "answer", "code": "TOO_SHORT"}]` after the teacher added a pair, and in a fifth run `[{"field": "answer", "code": "TOO_LONG"}, {"field": "answer[0]", "code": "INVALID_FORMAT"}]` after the teacher removed a pair (the real body is then longer than the item)
- **WHEN** the student sends
- **THEN** in the first run the left items 1 and 3 are marked as R5-S3 says, each with the message "This match is not valid. Reload the lesson and pair this item again." (Russian «Эта пара недопустима. Загрузите урок заново и снова выберите пару.») under it, focus is on the first, and the pairs stay
- **AND** in the second run any other code shows the text of `fieldErrors.<code>` alone under item 2, and a code with no `fieldErrors` key (a fourth run, `answer[1]` with `NO_SUCH_CODE`) reads the not-valid text of the first run, never the raw key
- **AND** the third run shows the danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no item marked (web-student-content R4-S11 and R4-S16), focus stays on "Send", and "Reload" shows the lesson with the new content and the stored answers
- **AND** the fifth run shows the same banner and no marked item: the frame lets a code at `answer` win over the codes at `answer[i]` (web-student-content R4-S16 and `AnswerFrame`), so the INVALID_FORMAT of `answer[0]` marks nothing, focus stays on "Send" and the pairs stay
- **AND** the marks and messages are cleared when the next send starts, and an `answer[i]` at or past the current left count marks nothing (web-student-content R4-S17)

#### Scenario: web-item-matching/R5-S7 A missing item, a locked answer, a too large body and any other failure are the frame's banners
- **GIVEN** a matching item with every left item paired and a `PUT` answering 404 (the re-read of the lesson answering 404 in the first run and 200 in the second), in a third run 409 `HOMEWORK_LOCKED`, in a fourth 413 `FILE_TOO_LARGE`, in a fifth 500 and in a sixth a network failure
- **WHEN** the student sends
- **THEN** each outcome is the one web-student-content R4-S12 and R4-S13 give (the not-available state; in the third run the locked state of web-student-content R8, the line "This item is in homework you sent" with focus as R4-S13 says; then the banners "The answer could not be sent. Try again." and "The answer is too large to send. Shorten it and send again."), with focus as they say
- **AND** the pairs stay in the lists, no item is marked, and the banner clears when the next send starts
- **AND** a corrupt matching item with no left item (the content `{"left": [], "right": []}`; only a corrupt payload reaches it) shows the form with the muted empty line of the `View` and "Send", `check` returns nothing and never throws, "Send" sends `{"answer": []}` and the frame's flow applies to whatever the response is (a 200 is read back as R5-S2 says; a 400 at `answer`, if the backend gave one, is the banner with "Reload" of R5-S6; a component test with a stubbed 400 covers the banner)

#### Scenario: web-item-matching/R5-S8 The messages and Send fit a phone in English and Russian
- **GIVEN** a matching item of 25 pairs with a left and a right of 100 letters (one with no space) among them, no item paired, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend)
- **WHEN** the student presses "Send"
- **THEN** the 25 messages stand under their items, wrap (`overflow-wrap: anywhere`) and none is clipped, the items wrap with their text, no item is wider than the box, and the page has no horizontal scroll
- **AND** focus is on the first item, not hidden by the tab bar (WCAG 2.4.11) and its ring not clipped by the message below it, and "Send" is full width and not hidden when focused

#### Scenario: web-item-matching/R5-S9 A marked item reads its state and its message
- **GIVEN** the item of R5-S3 after a failed send, and a second item marked by a 400 (a browser test with the accessibility tree, and the screen-reader check of the live check)
- **WHEN** the marked item has focus
- **THEN** its accessible description is the text of its message (through `aria-describedby`, whether or not a reader announces `aria-invalid`), and it is a native `button` with no changed `role`
- **AND** the marked state is never colour alone: the border is `--border-width-strong` against `--border-width` of an unmarked item, and the message carries the alert icon and its text
- **AND** under a hover (`@media (hover: hover)`, a browser test with computed styles) a marked item keeps its danger border and a disabled item changes nothing, whatever the order of the rules in the stylesheet
- **AND** an unmarked item, a disabled one and a pending one are told apart from a marked one by the attribute, the border weight or colour, and the message

### Requirement: R6 The result and the stored answer of a matching item

After a send and after a reload the matching item SHALL show its stored pairs in the lists and its result under "Check": the item result once and no rows. Each left item is marked in place (web-student-content R5), a wrong one followed by "Right answer: <right>". Nothing is marked when `answer`, `marks` or `acceptedAnswers` do not line up with the left count, or for a changed item. The teacher's results page keeps a row per left item.

#### Scenario: web-item-matching/R6-S1 A correct result has a row for every left item
- **GIVEN** a matching item of the content of R5-S1, answered `["яблоко", "собака", "дом"]` with the result `correct`, `marks` `["correct", "correct", "correct"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per pair" («Результат по парам»): each left item's button is marked correct (a `--border-width-strong` `--color-success-text` border, the `--color-success-background` fill and, inside the button after the text, the `right` icon at `--icon-size-small`, `aria-hidden`), its description the hidden word "Correct", its name and pair badge as before, with no "Right answer" and no "Your match" text
- **AND** the right items and the badges look and read as before a check, the item result word is the only visible word of the result, and no mark is a tab stop: after the lists the only stop is the frame's "Answer again"
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per pair" («Результат по парам») with three rows, one for each left item in the left order: the `right` icon at `--icon-size-small` (`aria-hidden`), the visually hidden word "Correct", the left text in weight 600 and the line "Your match: яблоко" (Russian «Ваша пара: яблоко»), the left text and the stored text each in a span with the content language as `lang`
- **AND** there a correct row has no "Right answer" line, and no row is a tab stop

#### Scenario: web-item-matching/R6-S2 A wrong result marks each left item and gives the right pair under a wrong one
- **GIVEN** a matching item of the content of R5-S1, answered `["яблоко", null, "собака"]` (a stored `null`, which only another API client can leave: the client's `check` never sends one and `itemChanged` does not rewrite the stored answer) with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"]]`, and in a further run whose left, right and stored texts are `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page, under "Not correct" («Неверно») and with no list, "apple" is marked correct; "dog", unpaired with no badge, is marked wrong (the danger tokens and the `wrong` icon) and followed under its button by the muted "Right answer: собака" (Russian «Правильный ответ: собака»); "house" is marked wrong and followed by "Right answer: дом"; a correct item has no such line, no right item is marked, and neither "Your match" nor "Not paired" is shown
- **AND** the right answer stands in a span with the content `lang` as plain text, never clipped or ended with an ellipsis, and in the further run the marked buttons and the right answers show the characters literally, with no `b`, `strong`, `a` or formula element
- **AND** in the `AnswerResult` of the teacher's results page the first row has the `right` icon, "apple" in weight 600 and "Your match: яблоко", the second the `wrong` icon, the hidden word "Not correct", "dog", "Not paired" (Russian «Без пары») in place of the match and the muted line "Right answer: собака", and the third the `wrong` icon, "house", "Your match: собака" and "Right answer: дом"
- **AND** there the left text, the stored text and the right answer are in spans with the content `lang`, never clipped or ended with an ellipsis, a correct row shows none of "Right answer", and in the further run the rows show the texts as literal text nodes (they go through `PlainText`), with no `b`, `strong`, `a` or formula element
- **AND** the strings are the keys `items.matching.result.perPair`, `.yourMatch`, `.notPaired` and `.rightAnswer`, not the keys of the other types; on the lesson page the right answer is `.rightAnswer`

#### Scenario: web-item-matching/R6-S3 After a result the lists stay editable, the buttons carry no marks, and a new send replaces the rows
- **GIVEN** the item of R6-S2 (first run) shown with its result
- **WHEN** the student, without sending, presses "house" (undoing its pair), pairs "dog" with "собака", pairs "house" with "дом", then undoes both, pairs "house" with "собака" again and leaves "dog" unpaired, then pairs "dog" with "дом", and presses "Check"
- **THEN** as soon as a left item's match differs from the checked one that item has no mark, no right answer and no reserved space, while the others keep theirs ("apple" keeps its mark throughout); picking an item alone changes no mark
- **AND** when "house" holds "собака" and "dog" nothing again, their marks and right answers are back with no request, and the "previous answer" line of web-student-content R5-S6 is gone; while some left item differs that line is shown
- **AND** no pair changes the item result or writes the frame's live region, and "Check" has the same label and is enabled
- **AND** the `PUT` carries the new pairs, the old result block stays under the `View` with `aria-busy="true"` while it is held, "apple" keeps its mark, and when the re-read returns, the item result and all marks and right answers come from it and the result word is announced again, also when it is the same

#### Scenario: web-item-matching/R6-S4 Rows that do not line up are not drawn, and a null answer shows "Not paired"
- **GIVEN** `matching` over content with three left items (component and unit tests, one case per row): `marks` null; `marks` of two elements; `acceptedAnswers` of four arrays; checked `answer` of two elements; `marks` not an array; `marks` `["correct", 5, "wrong"]`; `acceptedAnswers` `[["a"], "b", ["c"]]`; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no item and shows no right answer, and neither throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` of three marks, `acceptedAnswers` of three arrays and `answer` of three elements the `AnswerResult` renders the rows of R6-S1 and the `View` its marks; in a row an `answer` element that is `null` shows "Not paired" and a non-string one the same, each with "Right answer: ..." under it when its mark is wrong
- **AND** on the lesson page a stored `null` is marked on the unpaired left item, and a stored element the `View` cannot show leaves its item unpaired with no mark
- **AND** a wrong left item whose accepted list is empty is marked wrong with no right-answer text

#### Scenario: web-item-matching/R6-S5 A reload shows the stored pairs with numbers in left order and the result
- **GIVEN** a lesson with a matching item of four left items whose `GET .../answers` entry holds `answer` `["яблоко", null, "дом", "дерево"]` (three pairs; the content is the left items "apple", "dog", "house", "tree" and the right items "дерево", "дом", "собака", "яблоко") with the result `wrong`, `marks` `["correct", "wrong", "correct", "correct"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"], ["дерево"]]`, and a second matching item with no entry, and `[]` in a second run (a component test, and Playwright against the real backend after a send and a reload)
- **WHEN** the page is shown
- **THEN** the paired left items 1, 3 and 4 and their right items show the badges "1", "2" and "3" (the k-th paired left item is pair k, on both items of the pair), the second left item is unpaired, no message is shown, no item is pending, the stored answer fits, so the View makes no `onAnswer` call, the status regions of the View and the frame say nothing about pairs, and its result block is shown, "apple", "house" and "tree" marked correct and "dog" marked wrong with "Right answer: собака"; the second item shows every item unpaired, no mark and no result, with no "unsaved" marker
- **AND** a pair made afterwards takes the lowest free number (R3-S4): with the left item 2 paired it is "4", and after "undo" of pair 2 the next pair takes "2"
- **AND** the second run gives every item of every matching item unpaired, no mark and no result, and with the stored answers failing to load the items and "Check" are held as web-student-content R4-S14 says, with no mark

#### Scenario: web-item-matching/R6-S6 A changed item shows the note and drops the pairs that no longer exist
- **GIVEN** a matching item answered `["яблоко", "собака", "дом"]` with `itemChanged` true, `marks` and `acceptedAnswers` of three left items, while the teacher has since reworded "собака" to "пёс" (a component test; with the real backend the teacher edits the item through the API), in a second run the item now has four pairs, and in a third run two pairs (the teacher removed "house" and "дом"; "apple" with "яблоко" and "dog" with "собака" remain)
- **WHEN** the page is shown, and in the first run the student then presses "Send"
- **THEN** the neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands inside the result block, above the item result line, the pair of "dog" is dropped ("dog" shows unpaired, no mark and no message until a Send) and the other two pairs stay with their badges "1" ("apple" and "яблоко") and "2" ("house" and "дом")
- **AND** the Send of the first run sends no request: `check` finds "dog" unpaired (the stored "собака" is no longer a right text, so the mount report made it `null`), "dog" is marked "Pair this item." and has focus
- **AND** all three runs show the item result line, no rows, no mark and no right answer, also the first, where the units line up (marks of three, answer of three, three left items); the third run shows the two pairs whose left index and right text still exist, with the badges "1" and "2"
- **AND** a stored text that still exists keeps pointing at the right item now carrying it, the one text the View can show (design.md Risks), and the note is the only warning

#### Scenario: web-item-matching/R6-S7 The rows fit a phone screen in English and Russian
- **GIVEN** a matching item of 25 pairs all wrong, a left and a right of 100 letters (one with no space) among them, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every left item is marked wrong with its icon inside its button on the text's first line, the item texts and the lines "Right answer: ..." («Правильный ответ: ...») wrap anywhere and are not clipped, the item result «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** each right-answer line stands directly under its button, the next item `--space-group` below it, the lists and the messages keep the spacing of R5-S3, and no mark or right answer is a tab stop
- **AND** on the teacher's results page for that answer at 360 and 320 CSS px the left texts, the lines "Your match: ..." («Ваша пара: ...») and "Right answer: ..." are stacked lines that wrap anywhere and are not clipped, the rows stand `--space-group` apart (between the border boxes of two rows) and the lines inside a row no further apart than `--space-adjacent` (computed styles), no row is a tab stop, and the page has no horizontal scroll

#### Scenario: web-item-matching/R6-S8 The teacher's results page shows the same rows, with no content language
- **GIVEN** a teacher's results page (web-course-students R6) over an answers payload with a matching item of the content `{"pairs": [{"left": "apple", "right": "яблоко"}, {"left": "dog", "right": "собака"}]}` in its snapshot, answered `["собака", "яблоко"]` with `marks` `["wrong", "wrong"]` and `acceptedAnswers` `[["яблоко"], ["собака"]]`, a course whose content language cannot be read (`lang` is `''`) and in a second run a content language `en`, UI language `en`
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, the result line "Not correct" and two wrong rows through `AnswerResultItem` ("apple", "Your match: собака", "Right answer: яблоко"; "dog", "Your match: яблоко", "Right answer: собака"), the left items taken from the projected content, with no `correct` and no pair index in the DOM
- **AND** with `lang` `''` no span of the rows carries a `lang` attribute, and in the second run the left, match and right-answer spans carry `en`

#### Scenario: web-item-matching/R6-S9 A left item with an error shows no mark
- **GIVEN** the item of R5-S1 answered `["яблоко", "дом", "собака"]` with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"]]` (the checked data of R6-S9 to R6-S11), in a second run with a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `answer[1]` `INVALID_FORMAT`
- **WHEN** in the first run the student undoes the pair of "dog" and presses "Check"; in the second presses "Check", undoes the pair of "dog" and pairs it with "дом" again
- **THEN** in the first run "dog" shows "Pair this item." with the error look and focus, and no mark, mark icon or right answer, while "apple" and "house" keep their marks and right answer
- **AND** in the second run after the 400 "dog" shows its message and no mark while the others keep theirs; undoing the pair removes the message and leaves no mark; pairing "дом" again brings the mark and right answer back

#### Scenario: web-item-matching/R6-S10 What a screen reader gets from a marked left item
- **GIVEN** the item and checked data of R6-S9, in `en` and in `ru`, in a course whose content language is the other of the two
- **WHEN** the items are read by their accessible name and description, and the student presses "Check" and the re-read returns the same result
- **THEN** the names are those without marks ("apple, pair 1", "dog, pair 2"); the description of "apple" is "Correct" («Верно»), of "dog" and "house" "Not correct" («Неверно») followed by "Right answer: собака" or "Right answer: дом"; a right item has no description from a mark
- **AND** the hidden word and the "Right answer" words carry the UI language as `lang` and the right answer the content `lang`, the icons are `aria-hidden`, no item has `aria-invalid`, and the marks add no live region, `role="alert"` or tab stop
- **AND** the result word is written once to the frame's live region, the View's status says nothing about the result, and focus after "Check" is as web-student-content R5 and R4 say, never on `<body>`

#### Scenario: web-item-matching/R6-S11 A send in flight and a locked item keep the marks
- **GIVEN** the item and checked data of R6-S9 with its marks, in separate runs: the `PUT` held; the `PUT` answering 500; the entry with `locked` true (a sent homework); the live lesson whose session has ended
- **WHEN** "Check" is pressed in the first two runs, and the page is shown in the others
- **THEN** every button is disabled and the unchanged left items keep their marks, also after the 500 beside its banner
- **AND** a marked button is dimmed whole, its icon included (`--opacity-disabled`), and the right-answer lines are not dimmed

#### Scenario: web-item-matching/R6-S12 Held-back marks, a partial result and a removed or restarted answer mark nothing
- **GIVEN** an answered matching item, in separate runs: `marks` and `acceptedAnswers` null (attempts left); a `PUT` answering 200 whose re-read fails, then succeeds on "Try again"; a later read of the answers that no longer has the entry; a confirmed "Answer again"
- **WHEN** each state is shown
- **THEN** no item is marked and no right answer is shown: the held-back result is the result line alone, the partial result is that of web-student-content R4-S9, and after the removal and the restart there is no result
- **AND** after "Try again" succeeds the marks and right answers of the new read are shown

#### Scenario: web-item-matching/R6-S13 The marked look holds under a hover and a focus, and no text jumps
- **GIVEN** (Playwright) a matching item answered wrong, at 1280 CSS px
- **WHEN** the result is shown, and the pointer and then the keyboard focus go to a marked left item
- **THEN** each left item has the border colour and fill of its mark, and under a hover keeps its status border
- **AND** the badge and the text start where they started before the check, and the focus ring of the focused marked item is shown whole around it

#### Scenario: web-item-matching/R6-S14 The previews and the teacher's results page mark no item
- **GIVEN** a matching item with a stored answer, shown in the lesson preview, the editor preview and the teacher's results page (component tests)
- **WHEN** each is shown
- **THEN** no button has a mark, mark icon, hidden word or right answer
- **AND** the preview shows no result, and the results page shows the rows of R6-S8

### Requirement: R7 Extra right items in the editor and the views

The matching `Editor` SHALL let the teacher add and remove up to 10 extra right items, listed after the pairs, and SHALL keep them as `extraRights` through every edit. The check before Save and a backend 400 mark an extra at its input, or the list under its Add row. `project` SHALL offer the extras among the shuffled rights in both previews; the student view shows the backend's list; neither marks an extra. A student may choose an extra.

#### Scenario: web-item-matching/R7-S1 The block of extra right items, its parts, names and empty state
- **GIVEN** a selected matching item with two pairs and no `extraRights`, in a second run with `"extraRights": ["cycling", "  "]`, and in a third run a Russian course with `"extraRights": ["бег"]`, UI language `en` (a component test)
- **WHEN** the editor is shown
- **THEN** after the "Pairs" group (after "Add pair" and its counter, outside that group) stands a group named "Extra right items (optional)", described by the hint "They belong to no left item and are shuffled in with the right items. Up to 500 characters each."
- **AND** in the first run the group holds the hint, a quiet button "Add extra item" with the `plus` icon and the counter "Extra right items: 0 of 10", with no list and no input
- **AND** in the other runs the extras are the items of one ordered list in the stored order, each with a native single-line input named "Extra right item 1", "Extra right item 2" with that text as its visible label, holding the stored text, carrying the content language as `lang`, with no `maxlength` and no key handler of the page, and an icon button `close` whose tooltip reads "Remove extra item" and whose name is "Remove extra item: cycling", or "Remove extra item: Extra right item 2" for a blank text
- **AND** there is no "Up" or "Down" on an extra

#### Scenario: web-item-matching/R7-S2 Extras are added up to 10 and removed at every count
- **GIVEN** the editor of R7-S1 over an item with two pairs and no extras (a component test)
- **WHEN** the teacher presses "Add extra item" until there are 10 extras, then removes them one by one until none is left
- **THEN** each "Add extra item" appends one empty input last, calls `onChange` once and raises the counter from "Extra right items: 1 of 10" upwards
- **AND** at "Extra right items: 10 of 10" the button "Add extra item" is natively `disabled` with the disabled opacity, and it is enabled again after a removal
- **AND** every "Remove extra item" is enabled at every count, down to the last, and after the last removal the list is gone and the counter reads "Extra right items: 0 of 10"
- **AND** the counter is in tabular figures, is no live region and has no `role`, and no confirmation is asked and no request is sent

#### Scenario: web-item-matching/R7-S3 The emitted payload keeps the extras and leaves out an empty list
- **GIVEN** the editor over saved items (a component test): (a) with `"extraRights": ["cycling", "cooking"]`, (b) with no `extraRights`, (c) with `"extraRights": []`
- **WHEN** in each run the teacher types into a left text, moves a pair, adds a pair and removes a pair, then in (a) edits the first extra and removes both extras
- **THEN** in (a) every `onChange` for a pair holds `extraRights` `["cycling", "cooking"]` beside `pairs`, an edit of an extra emits the new list as typed, and after the last removal the emitted payload has no `extraRights` key
- **AND** in (b) every emitted payload has `pairs` alone, and in (c) every one holds `"extraRights": []`

#### Scenario: web-item-matching/R7-S4 Opening emits nothing, and add and undo is not dirty
- **GIVEN** three saved items with no unsaved changes: with no `extraRights`, with `[]` and with `["cycling"]` (a component test with the item pane)
- **WHEN** each is opened, then "Add extra item" is pressed and the new extra is removed
- **THEN** opening calls no `onChange` and the note reads "Saved" with "Discard" disabled
- **AND** after the add the note reads "Unsaved changes", and after the removal the payload equals the saved one, the note reads "Saved" and "Discard" is disabled again
- **AND** removing the stored extra "cycling" reads "Unsaved changes"
- **AND** after a list reload changes a clean item's stored payload from no `extraRights` key to `[]`, and in a further run from `[]` to no key, an add and a removal read "Saved" again

#### Scenario: web-item-matching/R7-S5 The extra rows follow the payload on Discard and Load saved version
- **GIVEN** a saved item with `"extraRights": ["cycling"]` whose extra the teacher has removed and two new ones added and typed (a component test)
- **WHEN** the teacher confirms "Discard changes", and in a second run the draft is reset by "Load saved version" (web-content-items R8-S17)
- **THEN** the extras show the saved list alone, "cycling", with the counter "Extra right items: 1 of 10", and the messages of an earlier Save are gone
- **AND** the next edit emits the saved list, not the discarded one

#### Scenario: web-item-matching/R7-S6 A malformed `extraRights` does not break the editor
- **GIVEN** stored payloads with two valid pairs and `extraRights` (a) `"cycling"`, (b) `["a", 5, null]` (stubbed, a component test)
- **WHEN** the editor is shown and then a left text is edited
- **THEN** in (a) there is no extra row, and in (b) there are three rows "a", "" and ""
- **AND** nothing is emitted on mount, and nothing throws
- **AND** the edit emits, in (a), no `extraRights` key, and in (b) `["a", "", ""]`

#### Scenario: web-item-matching/R7-S7 The check before Save reaches the extras
- **GIVEN** items with unsaved changes, UI language `en`, over pairs `{"go", "идти"}` and `{"walk", "ходить"}` unless said (a component test): (a) extras `["", "идти", "ехать", "ехать", "go"]`; (b) both rights the same 101 letters "a"; (c) one right of 101 letters "a" and an extra equal to it; (d) two equal extras of 501 letters "b", and a right of 501 letters with an extra equal to it; (e) a blank right in pair 2 and a blank extra; (f) one pair and a blank extra
- **WHEN** the teacher presses "Save"
- **THEN** in (a) no request is sent, `payload.extraRights[0]` is `REQUIRED` with "Enter the extra item or remove it.", `[1]` and `[3]` are `INVALID_FORMAT` with "This extra item repeats a right item or an earlier extra one. Each must differ.", and "go", equal to a left, is accepted
- **AND** in (b) pair 2's right is marked `INVALID_FORMAT`, and in (c) `payload.extraRights[0]` is marked `INVALID_FORMAT`
- **AND** in (d) the check reports nothing for these texts and the request is sent
- **AND** in (e) focus is on the right input of pair 2, the first marked input in document order, and in (f) the check returns `payload.pairs` alone
- **AND** each marked extra input has `aria-invalid="true"`, its message under it with the alert icon and no `role="alert"`

#### Scenario: web-item-matching/R7-S8 A backend 400 at the extras is shown at its place
- **GIVEN** an item with unsaved changes and the extras `["x", "y", "z"]`, UI language `en`, and a `PATCH` answered by a stubbed 400 `VALIDATION_FAILED` with one error per run, held in one further run (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** `payload.extraRights[1]` shows under the second extra: `REQUIRED` "Enter the extra item or remove it.", `TOO_LONG` "The extra item is longer than 500 characters. Shorten it.", `INVALID_FORMAT` the repeat message of R7-S7, and `INVALID_TYPE` the text of `fieldErrors.INVALID_TYPE`
- **AND** `payload.extraRights` shows under the "Add extra item" row, with no input marked and the footer banner added as in R2-S4: `TOO_LONG` "Use at most 10 extra items." and `INVALID_TYPE` the text of `fieldErrors.INVALID_TYPE`
- **AND** an index the sent payload does not have, `payload.extraRights[9]`, shows no message and only the banner
- **AND** in the held run, where "x" is removed while the `PATCH` is in flight, an error at `payload.extraRights[1]` stands under "y", found by the row id of the Save press

#### Scenario: web-item-matching/R7-S9 Extras are saved and still there after a reload, against the real backend
- **GIVEN** the real backend, a teacher with a course and a saved matching item, in an `en` and a `ru` run
- **WHEN** the teacher adds two extra items, presses "Save" and reloads the page, then removes both, saves and reloads again
- **THEN** after the first reload the two extras stand in their order with the counter "Extra right items: 2 of 10" and the note "Saved"
- **AND** after the second reload there is no extra row and the counter reads "Extra right items: 0 of 10"

#### Scenario: web-item-matching/R7-S10 `project` offers the extras among the rights
- **GIVEN** the `matching` entry and the four pairs of R3-S5 (a unit test) with `extraRights` `["cycling", "", "  ", "яблоко", "cycling", 5, t]`, where `t` is 501 letters "a"; a payload whose only pair is blank with `extraRights` `["x"]`; `extraRights` that is not a list; and payloads built so that the shuffle would put every pair's right at its own left index while the extras are elsewhere or swapped
- **WHEN** `project` is called with each, twice with the first
- **THEN** the first result has exactly the keys `left` and `right`, `right` being the four rights, "cycling" and `t` alone, in the same order in both calls
- **AND** with no complete pair the result is `{"left": [], "right": []}`, and a non-list `extraRights` counts as none
- **AND** where each pair's right would stand at its own left index, the rights are rotated by one position, whatever stands after the last pair, so no result has every pair in line

#### Scenario: web-item-matching/R7-S11 The student view and both previews offer the extras with nothing that marks them
- **GIVEN** an item with three pairs and two extras (component tests): the student's page over the backend's content with five rights, the editor's "How students see it" box and the lesson preview page
- **WHEN** each is shown
- **THEN** "Items" holds three buttons and "Matches" five, on the student's page in exactly the order received
- **AND** no button, attribute, class or text tells an extra from a right, and no new hint or line is shown

#### Scenario: web-item-matching/R7-S12 Matches left over do not stop Send, and a chosen extra is sent
- **GIVEN** the student's page of R7-S11 (a component test over stubbed requests)
- **WHEN** the student pairs every left item, one of them with an extra, and presses "Send"
- **THEN** no item is marked "Pair this item.", and one `PUT` is sent whose `answer` holds the chosen right text of each left item in the left order, the extra among them
- **AND** the matches left over stay unpaired, with no badge and no message

#### Scenario: web-item-matching/R7-S13 A chosen extra comes back paired and is marked wrong, against the real backend
- **GIVEN** the real backend, a matching item with an extra and no attempt limit, in an `en` and a `ru` content run
- **WHEN** the student pairs one left item with the extra and the others correctly, presses "Send" and reloads the page
- **THEN** the pair with the extra is shown paired with its number
- **AND** that left item is marked wrong with "Right answer: " and its right text, and the others are marked correct

### Requirement: R8 Extra right items in Russian, on phones and by keyboard

The controls and messages of the extra right items SHALL be in English and Russian, fit 360 and 320 CSS px with no side scroll and work by keyboard. A match of up to 500 characters SHALL show whole and wrapped, with its pair number visible, on the student page and in the previews.

#### Scenario: web-item-matching/R8-S1 The names and messages are in Russian
- **GIVEN** the editor over an item with extras `["бег", "", "бег"]` in a Russian course, UI language `ru` (a component test)
- **WHEN** it is shown, "Save" is pressed, and in further runs a stubbed 400 answers `payload.extraRights[0]` `TOO_LONG` and `payload.extraRights` `TOO_LONG`
- **THEN** the group is «Лишние правые элементы (необязательно)», the hint «Они не относятся ни к одному левому элементу и перемешиваются с правыми. Каждый не длиннее 500 символов.», the inputs «Лишний правый элемент 1», the button «Добавить лишний элемент», the Remove name «Удалить лишний элемент: бег» with the tooltip «Удалить лишний элемент», and the counter «Лишних правых элементов: 3 из 10»
- **AND** the messages are «Введите лишний элемент или удалите строку.», «Такой элемент уже есть среди правых или лишних. Они не должны повторяться.», «Лишний элемент длиннее 500 символов. Сократите его.» and «Допускается не больше 10 лишних элементов.»

#### Scenario: web-item-matching/R8-S2 The block fits a phone
- **GIVEN** an item with 10 extras, one of 500 characters and one a word of 500 letters without spaces, at 360 and at 320 CSS px, in `en` and in `ru` (a browser test)
- **WHEN** the editor is shown and "Save" is pressed with one extra blank
- **THEN** the page has no horizontal scroll, each remove button stands beside its input and inside the screen
- **AND** the hint, the message and the Add row with its counter wrap and none is clipped

#### Scenario: web-item-matching/R8-S3 A long match is shown whole and wrapped, with its number
- **GIVEN** an item with a match of 500 characters and one word of 500 letters without spaces among its extras, on the student page, the lesson preview page and the editor's "How students see it" box at 1280, 360 and 320 CSS px, with `en` and `ru` content and UI (a browser test)
- **WHEN** the page is shown and each long match is paired
- **THEN** the whole text is shown on as many lines as it needs, with no clamp and no ellipsis, side by side at 1280 and stacked at 360 and 320 on the two pages, and in the box as its own width decides (stacked under 28rem)
- **AND** the pair number stays visible beside the first line, and the page has no horizontal scroll

#### Scenario: web-item-matching/R8-S4 The Tab order runs through the extras
- **GIVEN** the editor over an item with two pairs and two extras, in `en` and in `ru` (a component test)
- **WHEN** the teacher tabs from the Title field and presses Enter in an extra input
- **THEN** the order is the Title field, the rows of the pairs (R3-S8), "Add pair", then for each extra its input and its Remove button, "Add extra item" (skipped when disabled), "Save" and "Discard" when enabled
- **AND** Enter in an extra input submits the editor form as in a pair input (R2-S1)

#### Scenario: web-item-matching/R8-S5 Add and Remove of an extra put focus on a named control
- **GIVEN** the editor over an item with the extras "a", "b" and "c" (a component test)
- **WHEN** the teacher presses "Add extra item", then removes the second extra, then the last one, then every one that is left
- **THEN** after the add focus is on the new input
- **AND** after a removal focus is on the input that took the removed one's place, else on the previous input, and after the only one left on "Add extra item"
- **AND** focus is never on `<body>`, and no confirmation is asked

#### Scenario: web-item-matching/R8-S6 A focused extra input is clear of the sticky footer and the tab bar
- **GIVEN** an item with 9 extras at 360 CSS px (a browser test)
- **WHEN** the teacher presses "Add extra item", and in a second run presses "Save" with only that last extra blank
- **THEN** the focused input is scrolled into view and hidden neither by the sticky footer nor by the tab bar, and its focus ring is whole
