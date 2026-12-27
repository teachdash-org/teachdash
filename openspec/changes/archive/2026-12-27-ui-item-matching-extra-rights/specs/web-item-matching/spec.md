# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
