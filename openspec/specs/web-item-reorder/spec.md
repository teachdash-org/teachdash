# web-item-reorder Specification

## Purpose
The Ordering item in the web client: the teacher's entries editor, where a mode (words,
sentences or letters) and 1 to 25 entries are typed, split into units shown as chips with
counts and limits, moved and removed, the check before Save and the backend 400 shown at the
entry it belongs to, the interactive view where a student selects units to build the answer
line and takes them back, in the item preview, the lesson preview and the student page, and
the item's row in the lesson outline, in English and Russian, on desktop and phones, and by
keyboard.

## Requirements

### Requirement: R1 The Ordering type, its draft and its row

The client SHALL register the item type `reorder` ("Ordering", short name "Order") as the ninth registry entry, after Matching in the picker group "Order and match". A new item opens as a draft (`initialPayload` is `null`, `draftPayload` is `{mode: "words", entries: [{units: []}]}`) and the first Save creates it. `project` gives the student's shape with each entry's units shuffled, `outlineText` the first entry's units joined.

#### Scenario: web-item-reorder/R1-S1 The reorder entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the entry of the code `reorder` is read and its functions are called with the content language `"en"` and again with `"ru"`
- **THEN** it is the ninth entry of the registry (index 8), after Theory, gap fill, the list choice, Matching, Multiple choice, Number answer, Written answer (web-item-free-text R1, the seventh entry, which stays so) and True or false (web-item-true-false R1, the eighth), and the picker lists it in the group "Order and match" after Matching, because the picker takes its order from the catalogue; its names are the keys `items.types.reorder.short`, `.full` and `.description` of the catalogue ("Order", "Ordering", "The student puts words, sentences or letters in order."; «Порядок», «Расстановка по порядку», «Ученик расставляет слова, предложения или буквы по порядку.»), and its icon is `tReorder`
- **AND** `initialPayload("en")` and `initialPayload("ru")` return `null`, and `draftPayload("en")` and `draftPayload("ru")` return `{"mode": "words", "entries": [{"units": []}]}`, a new object on each call (and a new `entries` array and `units` array), whatever the content language is
- **AND** the entry has an `AnswerResult` and a `check`, and no `answerBody` (the default body `{answer: value}` carries the placed texts): the student's answer and result are R5 and R6 of this capability

#### Scenario: web-item-reorder/R1-S2 `project` gives the student's shape, shuffles each entry and never shows the correct order
- **GIVEN** the `reorder` entry (a unit test) and the payload `{"mode": "words", "entries": [{"units": ["I", "like", "green", "apples"], "hint": "Say what Anna likes"}, {"units": ["She", "reads", "books"]}]}`, the same units of the first entry in two other stored orders, an entry `["a", "b"]`, an entry `["go", "go", "went"]`, a `"hint": "  "` and a `"hint": 5`, a one-unit entry, an entry with `"units": []`, a `null` entry, an entry whose `units` is `"x"`, an entry whose units hold `null`, `5` and a blank string, the modes `"letters"`, `"sentences"` and `"paragraphs"`, and the payloads `null`, `{"entries": "x"}` and `{}`
- **WHEN** `project` is called with each, twice with the first
- **THEN** the first result is an object with the keys `mode` and `entries` only, `mode` `"words"`, and two entries, each with the key `units` and, only for an entry whose stored `hint` is a non-blank string, the key `hint` with that text; no key beyond these appears anywhere in its JSON
- **AND** both calls with the first payload return equal results; the units of each result entry are the stored units of that entry as a multiset (each stored unit as often as stored), and for an entry with at least 2 distinct units the result order is never equal to the stored order, whatever the stored order is (the first entry, its two other stored orders, `["a", "b"]` and `["go", "go", "went"]`): a shuffle that happens to equal the stored order is rotated by one place
- **AND** the preview's order may differ from the student's backend order (item-reorder R3): the client does not copy the backend's generator, and the accepted result is only that the same units give the same shuffle in every call
- **AND** an entry with fewer than 2 units, a `null` entry, an entry with no usable `units` array and a unit that is not a non-blank string are left out (the units that are blank or not strings are dropped from their entry), a `hint` that is blank or not a string is omitted, `mode` is kept when it is `words`, `sentences` or `letters` and reads `"words"` otherwise, and `null`, `{"entries": "x"}` and `{}` give `{"mode": "words", "entries": []}` without throwing

#### Scenario: web-item-reorder/R1-S3 `outlineText` gives the first entry's units joined and never throws
- **GIVEN** the `reorder` entry (a unit test) and the payloads: mode `words` with the first entry `["I", "like", "green", "apples"]` and a second entry; mode `sentences` with `["First, wash the rice.", "Then boil it."]`; mode `letters` with `["c", "a", "t"]`, with `["ch", "a", "t"]`, with the composed `["é", "a"]` and with the decomposed `["e\u0301", "a"]`; mode `words` whose first entry has `"units": []` and a second with units; `{"entries": [null, {"units": ["a", "b"]}]}`; `{"mode": "words", "entries": [{"units": [5, "a", "b"]}]}`; `null`; `{"entries": "x"}`
- **WHEN** `outlineText` is called with each
- **THEN** the results are "I like green apples" (the units joined by single spaces), "First, wash the rice. Then boil it." (sentences joined by a space), "cat" (letters, every unit one user-perceived character: joined without spaces), "ch a t" (a unit longer than one character: joined by spaces), "éa" and "e\u0301a" (a composed and a decomposed "é" each count as one character), "" (the first entry has no unit, so nothing, with no look at the later ones), "a b" (a `null` entry is skipped), "a b" (a non-string unit is skipped), "" and ""
- **AND** the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-item-reorder/R1-S4 The row shows the icon, the short name and the units, wrapped
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a reorder item in the mode `sentences` whose first entry is `["First, the water boils at one hundred degrees Celsius at sea level.", "Then the steam rises from the pot and fills the whole kitchen with warmth."]`, at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the units «Сначала вода закипает при ста градусах Цельсия на уровне моря.» and «Потом пар поднимается над кастрюлей и наполняет всю кухню теплом.» (a browser test against the real backend); and, in a stubbed component run (a stubbed `GET`: states the backend refuses to store), a third reorder item whose first entry has no unit, a fourth whose payload is corrupt (`{"entries": 5}`), and an item in the mode `words` whose first entry is `["<b>x</b>", "**a**", "$$a$$", "[l](u)"]`
- **WHEN** the teacher opens the lesson page and chooses the reorder row
- **THEN** the row has the muted icon `tReorder` and the short name "Order" (Russian «Порядок») in the type column, which fits `--type-label-width` without breaking the word (web-content-items R13-S1), and the whole text of the row (the two sentences joined by one space) wrapped on as many lines as it needs, never clamped; in the stubbed run the rows of the empty and of the corrupt item show the short name alone
- **AND** in the stubbed run the row of the literal item shows `<b>x</b> **a** $$a$$ [l](u)` as characters, with no `b`, `strong`, `a` or formula element made from them: the outline row, the chips (R2-S9), the View's buttons and its hint (R3-S1) are the places where a unit's or a hint's text is shown, and all show it literally
- **AND** the accessible name of the row is "Order, " followed by the whole text of the row, the selected row is marked as the other rows are, the editor heading of the item is "Ordering" («Расстановка по порядку»), and the page has no horizontal scroll at 360 CSS px

#### Scenario: web-item-reorder/R1-S5 A pick of "Ordering" opens the draft and the first Save creates the item, against the real backend
- **GIVEN** the real backend, a teacher with a course whose target language is `en`, a lesson with a part holding no item, and the picker open, at 1280 CSS px (`desktop-chromium`) and in a second and a third run at 360 CSS px (`phone-chrome` and `phone-safari`)
- **WHEN** the teacher activates the entry "Ordering", types "I like green apples" into the text area of the entry, and presses "Save" once
- **THEN** after the pick no request of any kind has been sent, the editor shows the mode "Words" checked, one entry with its text empty, no chip and the count "0 of 25 units", the counters "Entries: 1 of 25" and "Units in all entries: 0 of 200", "Up", "Down" and "Remove entry" natively `disabled`, and the muted preview line "Appears here after you save the item." stands in place of the box (web-content-items R15-S1, R15-S2)
- **AND** at 1280 CSS px the part holds one row "Order, Not saved yet" with `?item=new`; at 360 CSS px no draft row is shown, since the outline is not shown (R15-S3), and `?item=new` is in the address
- **AND** after the typing the chips read "I", "like", "green", "apples" and the count "4 of 25 units"; after "Save" exactly one `POST` is sent with the body `{"type": "reorder", "payload": {"mode": "words", "entries": [{"units": ["I", "like", "green", "apples"]}]}}`, with no `title` key and no `hint` key (R16-S1)
- **AND** the answer 201 gives the new id in the address, the note "Saved", the preview box with the View, and focus on the editor heading (R16-S2); at 1280 CSS px the part holds exactly one row "Order, I like green apples" with the new id, and at 360 CSS px the editor view stays (R16-S3)

#### Scenario: web-item-reorder/R1-S6 Discarding an edited reorder draft sends nothing, against the real backend
- **GIVEN** the draft of R1-S5 open and edited with text in the entry, at 1280 CSS px and in two runs at 360 CSS px
- **WHEN** the teacher presses "Discard", and then "Discard changes"
- **THEN** "Discard changes?" is asked first (web-content-items R17-S2), and after "Discard changes" focus is on the part's "Add item" and the part holds no item: at 1280 CSS px the draft row is gone, at 360 CSS px the outline is shown (R17-S7) with no draft row
- **AND** no `POST` and no other request of the item was sent during the run

### Requirement: R2 The entries editor: mode, entries, units, limits, the check and the messages

The `Editor` SHALL offer the mode (Words, Sentences, Letters) and 1 to 25 entries (at most 200 units and 10,000 characters in all): text split by mode into counted chips, an optional hint, "Up", "Down" and "Remove entry" behind a dialog. It emits `{mode, entries}` on change, never on mount. A mode change re-splits and flags units that no longer fit. A check stops Save before any request; one mapper places it and a 400. A characters counter shows only over the cap. Focus goes to a named control.

#### Scenario: web-item-reorder/R2-S1 The editor is a labelled group with a mode group and entry rows with named controls
- **GIVEN** a selected reorder item `{"mode": "words", "entries": [{"units": ["I", "like", "green", "apples"], "hint": "Say what Anna likes"}, {"units": ["She", "reads", "books"]}]}`, UI language `en`, and in a second run a Russian course and the UI language `ru` with the units «Я», «люблю», «зелёные», «яблоки» (hint «Скажи, что любит Анна») and «Она», «читает», «книги» (a component test)
- **WHEN** the editor is shown
- **THEN** below the Title field there is a group named "Entries" («Задания») with a muted `--text-small` hint above the mode group and the rows that reads "Each entry is one exercise." (Russian «Каждое задание становится отдельным упражнением.»; the limits are not repeated, the counters under the list show them), and the group is described by the hint
- **AND** under the hint stands a `<fieldset>` whose visible `<legend>` reads "Mode" («Режим») and which holds three native radios in this order, "Words", "Sentences" and "Letters (unscramble a word)" (Russian «Слова», «Предложения», «Буквы (собрать слово)»), each a `Choice` label as one hit target, "Words" checked, and under them the muted `--text-small` instruction of the checked mode, "Type the words in the correct order, separated by spaces. Punctuation stays with its word. A word is up to 100 characters." (Russian «Введите слова в правильном порядке через пробел. Знаки препинания остаются при своём слове. Длина слова: до 100 символов.»), which is the `aria-describedby` of the fieldset; the instruction of the other two modes is in R2-S11
- **AND** under the mode group the entries are the items of one ordered list in the stored order, each `<li>` holding one inner element with `role="group"` named by its level-3 heading "Entry 1" («Задание 1»), "Entry 2", with no card and no indent
- **AND** each entry holds the muted word buttons "Up", "Down" and "Remove entry" named "Up: Entry 1", "Down: Entry 1" and "Remove entry 1" (Russian «Вверх: Задание 1», «Вниз: Задание 1», «Удалить задание 1»); a text area named "Entry 1, text" («Задание 1, текст») holding "I like green apples" (R2-S10), three rows, resizable vertically, carrying the content language as `lang`, with no `maxlength`, whose label is visually hidden; under it the read-only chips, an ordered list named "Entry 1, units in the correct order" («Задание 1, элементы в правильном порядке») with four items "I", "like", "green", "apples" in that order, none of them focusable or a control; under the chips the muted `--text-small` count "4 of 25 units" («4 из 25 элементов»), in tabular figures and no live region; and a text input "Hint (optional)" («Подсказка (необязательно)») holding the stored hint, described by the note "Students see it under the answer line. Up to 100 characters." («Ученик видит её под строкой ответа. До 100 символов.»)
- **AND** in the count "4 of 25 units" the "25" and "units" are joined by one no-break space (U+00A0) and "4", "of" and "25" by ordinary spaces (Russian «4 из 25 элементов»: «25» and «элементов» by U+00A0, «из» by ordinary spaces), proven by character code; the counters "Entries: 2 of 25" and "Units in all entries: 7 of 200" have a number after "of" and no noun, so ordinary spaces
- **AND** under the last entry stand the quiet button "Add entry" («Добавить задание») with the `plus` icon and the counters "Entries: 2 of 25" («Заданий: 2 из 25») and "Units in all entries: 7 of 200" («Элементов во всех заданиях: 7 из 200»); the Title field, the footer and the preview area are those of the Theory editor

#### Scenario: web-item-reorder/R2-S2 An entry is stacked at every width, the mode radios are stacked, and nothing touches or overflows
- **GIVEN** a reorder item in the mode `words` with two entries, one holding a word of 100 letters with no space and one holding eight short words, UI language `en`, and in further runs `ru`, at 360 CSS px (form column 336; the phone projects set the viewport and a touch pointer), and on `desktop-chromium` (a fine pointer) at 1280 (tree shown, form column 551), 1440 (tree shown, 640), 1600 (tree shown, 419.5) and 1920 (tree shown, 579.5) CSS px (a browser test); for information, the three mode radios measured 86.7, 116.5 and 244.0 CSS px wide in `en` (one row with the gaps 463.1, and 499.1 with a touch pointer) and 86.3, 145.2 and 212.4 in `ru` (the third 224.4 with a touch pointer; one row 459.9, and 495.9 with a touch pointer), wider than every phone column and than the form column at 1440 with the tree hidden (451.5) and at 1600 (419.5)
- **WHEN** the editor is shown
- **THEN** in every run an entry is one stacked block with no container query and no width media query for it: the head, the text area, the chips, the count and the hint input, each as wide as the form column (the text area and the hint input) or at most as wide (the chips and the count), `--space-group` apart, and their left edges equal; the mode radios are one column in every run (each radio's top is below the bottom of the one before it by at least `--space-inline`, the gap of the true-false radios, and their left edges are equal), a layout that does not change with the width
- **AND** the chips stand in one wrapping row with `--space-inline` between chips on a line and between lines, every chip's right edge inside the chip list's box, and the chip of the word of 100 letters wraps inside its own chip (`overflow-wrap: anywhere`, `max-inline-size: 100%`) with no horizontal scroll of the page at 360 CSS px; no scenario asserts how many lines the chips or a wrapped text take
- **AND** the head (heading and three word buttons) wraps under the heading when it does not fit, entries are separated by a `--color-divider` top edge with `--space-section` of padding, the buttons "Up", "Down" and "Remove entry" are at least `--control-height` high for a touch pointer, are `--space-button-gap` apart across (`--space-inline` between wrapped lines) and never touch the text area, and the focus ring of a radio, of the text area and of a button (2px with the offset of 2px) is complete and never touches a neighbour
- **AND** the native radio boxes of the mode group are inset like text by `(--row-action-size - --icon-size) / 2`, as every `Choice`, and the mode group's instruction wraps inside the column

#### Scenario: web-item-reorder/R2-S3 The counters follow the lists, and the limits are native disabled controls
- **GIVEN** the editor over an item with one entry holding no unit, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the editor is shown (state A), "Add entry" is pressed until 25 entries stand (state B), then a text of 8 units is typed into each of the first 24 entries and 9 units into the 25th (state C), and then "Remove entry" is pressed on the 25th and confirmed in its dialog (state D)
- **THEN** in state A the counters read "Entries: 1 of 25" and "Units in all entries: 0 of 200", "Remove entry" is natively `disabled`, and "Up" and "Down" are `disabled` (one entry)
- **AND** in state B "Add entry" is natively `disabled` with the disabled opacity, the counter reads "Entries: 25 of 25" (Russian «Заданий: 25 из 25»), "Up" of the first entry and "Down" of the last are `disabled` at every moment, and no key adds an entry over 25 since the control is disabled
- **AND** in state C the counter reads "Units in all entries: 201 of 200" in the danger text colour with the alert icon (`--icon-size-small`), "Add entry" is `disabled` by the 25 entries only, and no request is sent; in state D it reads "Units in all entries: 192 of 200" in the muted look, "Add entry" is enabled again and "Entries: 24 of 25"
- **AND** a disabled control shows no tooltip, and both counters are in tabular figures, are no live region and have no `role`, so nothing is announced when they change

#### Scenario: web-item-reorder/R2-S4 Typing emits the units as typed, mounting emits nothing, and a blank hint is never sent
- **GIVEN** the editor of R2-S1 over a saved item with no unsaved changes (a component test), UI language `en`
- **WHEN** it mounts, then the teacher types "s" at the end of the text of entry 2 and deletes it again, then types "Order!" into the hint of entry 2, clears it, types three spaces into it, and types ` Order! ` (a space at each end) into it
- **THEN** the mount calls no `onChange` and the note reads "Saved" with "Discard" disabled; each typed or deleted character calls `onChange` once with `{"mode": "words", "entries": [...]}` holding every entry in order, so after the first "s" the note reads "Unsaved changes" and entry 2 reads `{"units": ["She", "reads", "bookss"]}`, and after the deletion the payload equals the saved one, the note reads "Saved" and "Discard" is disabled again
- **AND** "Order!" gives `{"units": ["She", "reads", "books"], "hint": "Order!"}`; the cleared hint and the hint of three spaces (blank by `items/isBlank.ts`) give no `hint` key at all, never `""`; ` Order! ` is emitted exactly as typed, with its two spaces, since the backend stores values raw
- **AND** the text area keeps exactly what was typed (nothing is trimmed in the field), the entry order and the other entries' emitted units are unchanged by typing in one entry, and an entry with no unit is emitted as `{"units": []}`

#### Scenario: web-item-reorder/R2-S5 Words mode splits the text on whitespace and keeps the punctuation on its word
- **GIVEN** the editor in the mode `words` over a draft (a component test), UI language `en`, and in a second run `ru`
- **WHEN** the teacher types into the text area, one run for each text: (a) `I like green apples`; (b) three spaces, `I`, three spaces, `like`, two spaces, `green`, two spaces (leading, inner and trailing spaces); (c) `I`, a tab, `like`, a line break, `green`; (d) `Hello, world!  It's ok.`; (e) `Привет, мир ёлка`; (f) the empty text and a text of three spaces; (g) a word of 100 letters; (h) a word of 101 letters; (i) `в`, a no-break space (U+00A0) and `лесу`
- **THEN** `onChange` carries the units `["I", "like", "green", "apples"]` for (a); `["I", "like", "green"]` for (b) and (c) (every run of whitespace is one separator, and the empty pieces at the ends are dropped; whitespace is the set of `items/isBlank.ts`, `Character.isWhitespace` of Java: space, tab, line feed, vertical tab, form feed, carriage return, U+001C to U+001F, U+1680, U+2000 to U+2006, U+2008 to U+200A, U+2028, U+2029, U+205F and U+3000, and not the no-break spaces U+00A0, U+2007 and U+202F); `["Hello,", "world!", "It's", "ok."]` for (d) (the punctuation stays on its word); `["Привет,", "мир", "ёлка"]` for (e); `[]` for (f); one unit of 100 letters for (g) and one unit of 101 letters for (h); the one unit `в\u00a0лесу` for (i) (a no-break space is content, not a separator)
- **AND** the chips and the count follow the units at once ("4 of 25 units" for (a); "0 of 25 units" for (f)), a unit of 101 letters has the over-limit look of R2-S9, and the text area keeps the typed characters, spaces and line breaks included

#### Scenario: web-item-reorder/R2-S6 Sentences mode takes one unit per line and drops blank lines
- **GIVEN** the editor in the mode `sentences` over a draft (a component test), UI language `en`, and in a second run `ru`
- **WHEN** the teacher types, one run for each text: (a) `First, wash the rice.` a line break `Then boil it.`; (b) `First, wash the rice.`, two line breaks, a line of three spaces, a line break, `Then boil it.` and a final line break; (c) two spaces, `First, wash the rice.`, two spaces, a line break, a tab and `Then boil it.`; (d) `First, wash the rice.` a carriage return and a line feed `Then boil it.`; (e) `I like tea` on one line; (f) a line of 500 letters and a line of 501 letters
- **THEN** `onChange` carries the units `["First, wash the rice.", "Then boil it."]` for (a) to (d) (blank lines are dropped, and each line is cut of the whitespace of R2-S5 at its ends, so the stored sentence is the sentence; a CRLF is one line break), the one unit `["I like tea"]` for (e) (a line is a unit whatever it holds), and a first unit of 500 letters and a second of 501 letters for (f)
- **AND** the second unit of (f) has the over-limit look of R2-S9 with the limit 500 and the first has not, spaces inside a line are kept as typed, and the text area keeps every typed character

#### Scenario: web-item-reorder/R2-S7 Letters mode without a space splits into user-perceived characters, with a code-point fallback
- **GIVEN** the editor in the mode `letters` over a draft (a component test), UI language `en`, and in a second run `ru`; `Intl.Segmenter` is the browser's, and in a further run it is removed from the environment
- **WHEN** the teacher types, one run for each text with no space: (a) `cat`; (b) the composed `éa` (U+00E9 and "a"); (c) the decomposed `e\u0301a` (U+0065 U+0301 and "a"); (d) an emoji U+1F600 and `a`; (e) two emoji U+1F600 and U+1F600; (f) the ZWJ sequence U+1F469 U+200D U+1F3EB and `a`; (g) `ёж`; (h) the letters "a" to "z" (26 letters)
- **THEN** with the browser's segmenter `onChange` carries `["c", "a", "t"]` for (a); `["é", "a"]` for (b); `["e\u0301", "a"]` for (c) (one unit of two UTF-16 units); the unit U+1F600 (two UTF-16 units) and `a` for (d); two units for (e), each of two UTF-16 units; the one unit U+1F469 U+200D U+1F3EB (five UTF-16 units, one grapheme) and `a` for (f), the first with the over-limit look of R2-S9 (the letters limit is 4 UTF-16 units, the backend's); `["ё", "ж"]` for (g); and 26 units for (h), the count reading "26 of 25 units" in the danger text colour with the alert icon (`--icon-size-small`), as the units counter of R2-S3 over 200 (a count of 25 or less keeps the muted look)
- **AND** in the run without `Intl.Segmenter` nothing throws and the text is split by code points: (a), (d), (e), (g) and (h) give the same units, (c) gives `["e", "\u0301", "a"]` (three units, the combining mark alone) and (f) gives U+1F469, U+200D and U+1F3EB as three units and `a`
- **AND** the text area keeps every typed character, and the splitting runs on each change with no network and no dependency

#### Scenario: web-item-reorder/R2-S8 Letters mode with spaces splits on the spaces, and a trailing space does not change the cut
- **GIVEN** the editor in the mode `letters` over a draft (a component test), UI language `en`, and in a second run `ru`
- **WHEN** the teacher types, one run for each text: (a) `ch a t`; (b) `c a t`; (c) `cat ` (a trailing space); (d) ` cat` (a leading space); (e) `c`, a line break, `a`, a tab and `t`; (f) `c  a` (two spaces); (g) `abcde f`; (h) two emoji U+1F600 U+1F600, a space and `a`; (i) three spaces; (j) «ст о л»; (k) `c`, a no-break space (U+00A0) and `a`
- **THEN** `onChange` carries `["ch", "a", "t"]` for (a) (each group between spaces is one unit); `["c", "a", "t"]` for (b); `["c", "a", "t"]` for (c) and (d) (the test "has a space" is made on the text with its outer whitespace of R2-S5 cut, so an invisible trailing or leading space does not turn the three letters into one unit "cat"); `["c", "a", "t"]` for (e) (a line break and a tab count as spaces); `["c", "a"]` for (f); `["abcde", "f"]` for (g), the first unit with the over-limit look of R2-S9 (5 UTF-16 units against 4); `["😀😀", "a"]` for (h) (four UTF-16 units, within the limit); `[]` for (i); `["ст", "о", "л"]` for (j); `["c", "\u00a0", "a"]` for (k) (a no-break space is not whitespace here: the text has no space, so every user-perceived character is a unit)
- **AND** while the teacher types `cat` and then a space, the chips go from "c", "a", "t" to "c", "a", "t" (they do not flip to one chip "cat" and back), and the text area keeps every typed character

#### Scenario: web-item-reorder/R2-S9 The chips show the units in order, duplicates stay, and a unit over its limit has its own look
- **GIVEN** the editor over a draft in the mode `words` (a component test, and a browser test for the computed styles), UI language `en`, and in a second run `ru`
- **WHEN** the teacher types `go went go` into entry 1, then checks `letters` and replaces the text with `abcde f`, and then checks `sentences` and replaces the text with a line of 501 letters and a line `Fine.`; and in a further run types `<b>x</b> **a** $$a$$ [l](u)` as the text of entry 1 (mode `words`) and `<b>h</b> **x**` as its hint
- **THEN** in `words` the chips read "go", "went", "go" in the typed order, duplicates kept and not merged, and the count reads "3 of 25 units"; no message and no mark appear (a duplicate is allowed, and a repeat of all units is refused only at Save, R2-S25)
- **AND** in `letters` the chip "abcde" has the over-limit look: `--color-danger-background` fill, `--color-danger-text` text, the alert icon (`--icon-size-small`) and the visually hidden text ", too long" («, слишком длинный»), so its accessible text is "abcde, too long", and the chip "f" has the normal look (`--color-surface-sunken` fill, `--color-text`, `--radius`, padding `--space-adjacent` by `--space-inline`, `--text-base`, no `--color-control-border`); in `sentences` the chip of 501 letters has the over-limit look with the limit 500 and "Fine." has not
- **AND** the look of a chip is by its own unit and the mode's limit only: typing makes no message and no `aria-invalid` on the text area by itself (R2-S16 says when a message stands), and a chip is never focusable, never a button and never changes the text
- **AND** in the further run the chips hold the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` as text (the chip text goes through the shared plain text component, wrapping anywhere), the markup has no `b`, `strong`, `a` or formula element made from them, the chip list carries the content language as `lang`, and the hint input holds `<b>h</b> **x**` as typed

#### Scenario: web-item-reorder/R2-S10 A saved entry is shown joined by the mode's rule, and units the splitter cannot reproduce stay until the entry is edited
- **GIVEN** stored payloads (a stubbed `GET`, a component test), UI language `en`: mode `words` with `["I", "like", "tea"]`; mode `sentences` with `["First, wash the rice.", "Then boil it."]`; mode `letters` with `["c", "a", "t"]`, with `["ch", "a", "t"]`, with `["é", "a"]` (composed) and with `["e\u0301", "a"]`; and mode `words` with two entries, the first `["Go home", "now"]` (a unit with a space inside, which the API accepts) and the second `["She", "reads"]`
- **WHEN** each editor is shown, and for the last one, in a first run the teacher checks "Letters (unscramble a word)" at once, and in a second run types "s" at the end of the text of entry 2 and then "s" at the end of the text of entry 1
- **THEN** the text areas hold "I like tea" (words: joined by single spaces); "First, wash the rice." a line break "Then boil it." (sentences: joined by line breaks); "cat" (letters, every unit one user-perceived character: joined without spaces); "ch a t" (a unit longer than one character: joined by spaces); "éa" and "e\u0301a" (a composed and a decomposed "é" each count as one character), and the chips show the stored units
- **AND** in the last two runs the mount calls no `onChange`, the chips of entry 1 show "Go home" and "now" (the stored units, not a re-cut), the text area holds "Go home now", in the second run the first emission after the typing in entry 2 holds entry 1's stored units `["Go home", "now"]` unchanged and entry 2 as typed, and the emission after the typing in entry 1 holds `["Go", "home", "nows"]` (the first edit of an entry re-cuts it from its text); the change of the mode in the first run re-cuts every entry from its text: entry 1 becomes `["Go", "home", "now"]` and entry 2 `["She", "reads"]`
- **AND** the stored order and the stored texts of the units are never changed by a mount, and a stored unit with spaces at its ends (`" Go "`) is shown by its chip as stored

#### Scenario: web-item-reorder/R2-S11 A mode change re-splits the typed text, keeps it, and an entry that falls below 2 units gets no message until Save
- **GIVEN** the editor in the mode `words` over an item whose entry 1 holds the text `I like tea` and entry 2 holds `cat dog`, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Sentences", then "Words", then "Letters (unscramble a word)", then "Words" again
- **THEN** after "Sentences" the text areas still hold `I like tea` and `cat dog` (the typed text is kept as it is; only the cut changes), the chips of entry 1 are the one chip "I like tea" and the count "1 of 25 units", `onChange` is called once with the mode `sentences` and the units `["I like tea"]` and `["cat dog"]`, focus stays on the radio "Sentences", and no message, no mark and no status appears (an entry under 2 units is said by the check at Save, R2-S24, not before)
- **AND** after "Words" the chips are "I", "like", "tea" again (the old cut is restored from the kept text), after "Letters" the chips are "I", "like", "tea" (the text has spaces, so the groups are the units) and `onChange` is called once per change with the new mode and every entry re-cut, and focus stays on the radio that was pressed each time
- **AND** the instruction under the radios follows the checked mode: for "Sentences" "Type one sentence per line, in the correct order. A sentence is up to 500 characters." (Russian «Введите по одному предложению в строке в правильном порядке. Длина предложения: до 500 символов.»), for "Letters (unscramble a word)" "Type the letters of one word in the correct order. Without spaces every character is a unit; with spaces every group of up to 4 characters is a unit: “ch a t” gives ch, a, t." (Russian «Введите буквы одного слова в правильном порядке. Без пробелов каждый символ становится отдельным элементом; с пробелами элементом становится группа до 4 символов: «ст о л» даёт ст, о, л.»), and the fieldset's description follows

#### Scenario: web-item-reorder/R2-S12 A mode change that leaves every unit within its limit says nothing
- **GIVEN** the editor in the mode `words` over an item whose entries hold `cat dog` and `a b`, UI language `en`, and in a second run `ru` (a component test), and the hidden status empty
- **WHEN** the teacher checks "Letters (unscramble a word)"
- **THEN** the chips are "cat", "dog" and "a", "b", `onChange` is called once with the mode `letters` and those units, no text area carries `aria-invalid`, no message is shown, no chip has the over-limit look, no line stands under the mode group, and the Editor's visually hidden polite status (`role="status"`, always rendered) keeps its empty text: nothing is announced, since the native radio already says the new mode
- **AND** focus stays on the radio "Letters (unscramble a word)", no dialog opens, no banner is shown and no request is sent

#### Scenario: web-item-reorder/R2-S13 A mode change that leaves a unit over its limit in one entry marks that entry, names it under the mode group, says it once and moves no focus
- **GIVEN** the editor in the mode `words` over an item whose entry 1 holds `I like green apples` and entry 2 holds `cat dog`, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Letters (unscramble a word)" (no Save before)
- **THEN** the text area of entry 1 carries `aria-invalid="true"` with the danger border and `aria-describedby` naming the message under it, "2 units are longer than 4 characters. Shorten it or change the mode." (Russian «2 элемента длиннее 4 символов. Сократите его или смените режим.»; the plural forms of the noun by the language's rules: «1 элемент», «2 элемента», «5 элементов»), with the alert icon and no `role="alert"`; the chips "green" and "apples" have the over-limit look of R2-S9 and "I" and "like" have not; entry 2 shows nothing; the typed text is unchanged, nothing is cut and nothing is lost
- **AND** a visible line stands under the mode group's instruction, muted at `--text-small`, "Entry 1 does not fit this mode." (Russian «Задание 1 не подходит для этого режима.»), the number through `Intl.NumberFormat`; it is no control and carries no `aria-invalid`, no `role` and no icon, so the count of marked controls and the banner of web-content-items R7-S14 are unchanged by it (R2-S38 walks the other counts)
- **AND** the Editor's visually hidden polite status reads the same text, "Entry 1 does not fit this mode.", once; focus stays on the radio "Letters (unscramble a word)" (it does not move to the entry and is not on `<body>`), `onChange` is called once, no dialog opens, no confirmation is asked, no banner is shown and no request is sent; the note reads "Unsaved changes"
- **AND** with the one over-limit unit (`I like green` with "green" only) the message reads "1 unit is longer than 4 characters. Shorten it or change the mode." (Russian «1 элемент длиннее 4 символов. Сократите его или смените режим.»)
- **AND** in the unit line the count and its noun are joined by one no-break space (U+00A0), "2" and "units", "4" and "characters" (Russian «2» and «элемента», «4» and «символов»), and the other words by ordinary spaces, proven by character code

#### Scenario: web-item-reorder/R2-S14 A mode change that leaves units over the limit in several entries names them in one line and says it once
- **GIVEN** the editor in the mode `words` over an item whose entries hold `I like green apples`, `yellow banana` and `cat dog`, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Letters (unscramble a word)"
- **THEN** entries 1 and 2 show their messages ("2 units are longer than 4 characters. Shorten it or change the mode." and "2 units are longer than 4 characters. Shorten it or change the mode.") each under its own text area with its own mark, and entry 3 shows nothing
- **AND** the line under the mode group and the status read "Entries 1 and 2 do not fit this mode." (Russian «Задания 1 и 2 не подходят для этого режима.»), the status written once and not once per entry, and focus stays on the radio

#### Scenario: web-item-reorder/R2-S15 A status text equal to the current one is announced again, and a change that affects no entry writes nothing
- **GIVEN** the editor of R2-S13 (entry 1 `I like green apples`, entry 2 `cat dog`, mode `words`), UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Letters (unscramble a word)" (the status reads "Entry 1 does not fit this mode."), then "Words" (no entry has the problem), then "Letters (unscramble a word)" a second time, then "Words", then "Letters (unscramble a word)" a third time; and in a further run, after the first change, makes entry 2 `abcdefg hi` and checks "Words" and "Letters (unscramble a word)" again
- **THEN** the change to "Words" writes nothing (no entry is affected, so the status node keeps its text and nothing is announced), the second time the new text "Entry 1 does not fit this mode." equals the current one, so it is written with one no-break space (U+00A0) after it, the region's text changes and a screen reader says it again, and the third time the current text ends with that no-break space, so the new text differs from it and is written plain (the node text differs each time), as the true-false and free-text editors announce a repeat
- **AND** in the further run the text differs ("Entries 1 and 2 do not fit this mode.") and is written plain, with no trailing no-break space; the trailing no-break space is used only when the new text equals the current text
- **AND** after the change to "Words" the message and the mark of entry 1 are gone (no unit is over its limit any more, so the line, which lives while the problem exists, goes with it) and so is the line under the mode group, and after each later change the lines and marks are those of the new cut
- **AND** focus is on the radio that was pressed after each change, and "Discard changes", "Load saved version" and another item empty the status silently (R2-S17)

#### Scenario: web-item-reorder/R2-S16 A message about a unit over its limit follows the typing while it is shown, and goes when the problem is gone
- **GIVEN** the state after R2-S13 (mode `letters`, entry 1 `I like green apples` flagged with "2 units are longer than 4 characters. Shorten it or change the mode.", entry 2 `cat dog` not flagged), UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher deletes "apples" and the space before it from entry 1, then deletes "green" and the space before it, then types a space and `abcdefg` at the end of entry 1; then types a space and `abcdefg` at the end of entry 2; then presses "Save"
- **THEN** after the first deletion the message of entry 1 reads "1 unit is longer than 4 characters. Shorten it or change the mode." (it follows the typing), after the second deletion the message and the `aria-invalid` mark of entry 1 are gone at once (a message that stays after the fix would be false) and so is the line "Entry 1 does not fit this mode." under the mode group, its chips "I", "like" have the normal look, and the status keeps its text (it is not rewritten)
- **AND** after ` abcdefg` is typed at the end of entry 1 no message comes back (the entry is no longer flagged) but its chip "abcdefg" has the over-limit look, and in entry 2 no message appears while typing (an entry that was never flagged is not flagged by typing) but its chip "abcdefg" has the over-limit look
- **AND** "Save" runs the check (R2-S24), which flags every entry with a unit over its limit: entries 1 and 2 both get the message "1 unit is longer than 4 characters. Shorten it or change the mode.", which then follows the typing again as above, and the line under the mode group reads "Entries 1 and 2 do not fit this mode." while they are flagged; the other lines of the check about the units of an entry follow the typing the same way (R2-S36), and the messages about a hint or the mode stay until the next Save (R2-S37)

#### Scenario: web-item-reorder/R2-S17 "Discard changes" and "Load saved version" rebuild the editor from the saved payload
- **GIVEN** the editor of R2-S13 after the mode change (entry 1 flagged, the status written) and the teacher has also typed into the hint of entry 2 and the text of entry 2, UI language `en`, and in a second run `ru` (a component test over a stubbed save)
- **WHEN** the teacher presses "Discard" and confirms "Discard changes", and in a second run the draft is reset by "Load saved version" (web-content-items R8-S17), and in a third run another item is opened
- **THEN** the mode shows "Words" checked again, the entries hold the texts built from the saved units (R2-S10) and the saved hints, every message, mark and over-limit chip made after the mode change is gone, the line under the mode group is gone, and the status is emptied silently (nothing is announced by the emptying)
- **AND** a later mode change writes its status plain, since the current text is empty, and the typed text of the discarded edit is not restored

#### Scenario: web-item-reorder/R2-S18 The mode radios change by key, and focus stays on the checked radio
- **GIVEN** a browser test on Linux Chromium at 1280 CSS px on `desktop-chromium` (the key run is skipped with `test.skip` on `phone-chrome` and `phone-safari` and on any WebKit run, where Tab into a radio group differs from Chromium's) over the item of R2-S13, UI language `en`
- **WHEN** the teacher presses Tab from the Title field to the mode group, then ArrowDown twice, then ArrowUp, then presses Tab, and in a further run presses Space on a focused unchecked radio
- **THEN** the group is one Tab stop (the checked radio, "Words"), the first ArrowDown checks "Sentences" and the second checks "Letters (unscramble a word)", each change calls `onChange` once with the re-cut entries and focus stays on the radio just checked, ArrowUp checks "Sentences" again, and Tab leaves the group to "Down: Entry 1" ("Up: Entry 1" is `disabled` on the first entry), with no key handler of the page
- **AND** the status after the two ArrowDown presses reads "Entry 1 does not fit this mode." once: the change to "Sentences" affects no entry (no write) and the change to "Letters (unscramble a word)" writes the line; Space on an unchecked radio checks it and re-cuts as a click does

#### Scenario: web-item-reorder/R2-S19 "Add entry" appends an empty entry and puts focus on its text area
- **GIVEN** the editor of R2-S1 over a saved item with two entries at 1280 CSS px, and in a second run at 360 CSS px with the page scrolled to the end, and in a third run with 24 entries (a component test and a browser test)
- **WHEN** the teacher presses "Add entry"
- **THEN** a third entry is appended last with the heading "Entry 3", an empty text area named "Entry 3, text", no chip, the count "0 of 25 units", an empty hint, `onChange` is called once with the payload plus `{"units": []}`, the counters read "Entries: 3 of 25" and the units counter is unchanged, and focus is on the new entry's text area, not on `<body>`
- **AND** no message and no `aria-invalid` is shown on the new entry, nothing is announced, and no request is sent
- **AND** in the second run the new entry is scrolled into view and the focused text area is not hidden by the sticky footer or the tab bar; in the third run the 25th entry is added, "Add entry" is `disabled` and focus is on the new text area (not on the disabled button)

#### Scenario: web-item-reorder/R2-S20 "Remove entry" asks first, and each way out of the dialog puts focus on a named control
- **GIVEN** the editor of R2-S1 over a saved item with the entries A, B, C and D, UI language `en`, and in a second run `ru` (a component test, and the key runs on Linux Chromium at 1280 CSS px, skipped on `phone-chrome`, `phone-safari` and any WebKit run)
- **WHEN** the teacher presses "Remove entry 2" (B)
- **THEN** the app's confirmation dialog opens, as the item Delete dialog does (`design-code.md#Buttons, icons and tooltips/Button roles`: "Both always open a confirmation dialog ... A delete that acts at once is never muted."): a modal dialog named "Remove entry 2?" («Удалить задание 2?»), the text "Entry 2 and its units are removed from the editor. The item changes when you save." («Задание 2 и его элементы удаляются из редактора. Упражнение изменится, когда вы сохраните.»; the Russian is a draft no Russian speaker has read), and no sentence "This cannot be undone." (the body is true: a "Discard" brings back a saved entry but not one added in this session, so the body promises only what is certain), its buttons in this order, "Keep entry" («Оставить задание») first, focused and secondary, then the danger "Remove entry" («Удалить задание»), and the dialog's own close button; nothing is removed, `onChange` is not called and no request is sent while it is open
- **AND** "Keep entry" closes the dialog with the entry, its text, units and hint unchanged and puts focus back on the "Remove entry 2" button that opened it
- **AND** Escape closes the dialog in the same way, with the same focus on the "Remove entry 2" button, and the dialog's close button closes it in the same way, with the same focus
- **AND** "Remove entry" is a muted word button in the entry at every width (the danger look is the dialog's confirm button only), and focus is never on `<body>`

#### Scenario: web-item-reorder/R2-S21 A confirmed removal puts focus on the text area that took its place, per case
- **GIVEN** the editor of R2-S1 over a saved item with the entries A, B, C and D, each case on a fresh copy, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Remove entry 1" and "Remove entry" in the dialog (the first entry), in another case "Remove entry 2" and the confirm (a middle entry), in another case "Remove entry 4" and the confirm (the last entry), and in a last case removes entries until one stands
- **THEN** after removing the first, `onChange` is called once with B, C and D and focus is on the text area "Entry 1, text" holding B's text (the entry that took its place)
- **AND** after removing a middle one (B) `onChange` is called once with A, C and D and focus is on "Entry 2, text" holding C's text
- **AND** after removing the last one (D) focus is on "Entry 3, text" holding C's text (the entry before it)
- **AND** the counters and the numbers in the names follow ("Entries: 3 of 25", the units counter without the removed entry's units), the removed entry's messages go with it and the other entries keep theirs; at one entry "Remove entry" is natively `disabled`, so a further press opens nothing, and the dialog never leaves the list empty

#### Scenario: web-item-reorder/R2-S22 "Up" and "Down" move an entry and focus follows it, per case
- **GIVEN** the editor of R2-S1 over a saved item with the entries A, B and C in that order, UI language `en` and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Down: Entry 1", then "Down: Entry 2" (the same entry, now second), then "Up: Entry 3" (the same entry, now last), and in a further run on a fresh list presses "Up: Entry 3", then "Up: Entry 2"
- **THEN** after the first press the entries read B, A, C with `onChange` called once and focus on the moved entry's own "Down" (now named "Down: Entry 2"); "Up" of the first entry and "Down" of the last are natively `disabled` at every moment
- **AND** a move that brings the entry to the last position puts focus on its "Up" (after the second press, B, C, A: "Up: Entry 3")
- **AND** a move to the first position puts focus on its "Down" (in the further run after the second press, C, A, B: "Down: Entry 1"), never on the disabled button and never on `<body>`, as web-content-items R3-S8 and R3-S9 say for items; any other move leaves focus on the same button of the moved entry
- **AND** the texts, the hints, the units, the chips, the messages and the flags of R2-S13 move with their entry, the headings and names renumber by position, and no request is sent

#### Scenario: web-item-reorder/R2-S23 The entries are rewritten from the payload only when it no longer matches
- **GIVEN** the editor of R2-S1 over a saved item in which the teacher has typed "s" at the end of a text with the caret in the middle, and a component test over a stubbed save
- **WHEN** the teacher types another character, then a Save succeeds with the answer's payload equal to what was sent, then in a second run presses "Discard" and confirms "Discard changes", and in a third run the draft is reset by "Load saved version" (web-content-items R8-S17)
- **THEN** while typing and after the Save the texts, the caret, the chosen mode and the focus stay as typed in the same control (the entries keep their own identity), and a payload that holds units the splitter would cut differently (R2-S10) counts as matching the entries it was read as
- **AND** after "Discard changes" or "Load saved version" the entries show the saved payload (R2-S17), and the messages, the status line and the texts of an earlier unsaved edit are gone

#### Scenario: web-item-reorder/R2-S24 Missing, too few, too many and too long units stop the Save, with one message block under each entry
- **GIVEN** a reorder item with unsaved changes, UI language `en`, and in a second run `ru`, one run for each of the entries (a component test; mode in brackets): (a) an empty text (`words`) and a text of three spaces; (b) `only` (`words`); (c) the letters "a" to "z", 26 units (`letters`); (d) `go` and a word of 101 letters (`words`), and `a` and a line of 501 letters in the `sentences` mode, and `abcde f` and `abcdefg hijklmn` in the `letters` mode; (e) the 26 letters "a" to "z" and the unit "abcde", so 27 units, one over its limit (`letters`, with spaces: `a b c d e f g h i j k l m n o p q r s t u v w x y z abcde`); (f) the ZWJ sequence U+1F469 U+200D U+1F3EB, a space and `a` (`letters`); (g) the two emoji U+1F600 U+1F600, a space and `a` (`letters`)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH`, no `POST`) for (a) to (f), and the check returns one key per entry: `payload.entries[0].units` `["REQUIRED"]` for (a) (the message "Enter the units of this entry." («Введите элементы задания.»)), `["TOO_SHORT"]` for (b) ("Add at least 2 units." («Добавьте не меньше 2 элементов.»)), `["TOO_LONG"]` for (c) ("An entry has at most 25 units." («В задании не больше 25 элементов.»)), `["TOO_LONG"]` for each entry of (d) with "1 unit is longer than 100 characters. Shorten it or change the mode." for the 101 letters, "1 unit is longer than 500 characters. ..." for the 501, and "1 unit is longer than 4 characters. ..." for `abcde f` and "2 units are longer than 4 characters. ..." for `abcdefg hijklmn` (the count is by the units over the mode's limit, one key whatever the count), `["TOO_LONG"]` for (e) with two lines under the text area, "An entry has at most 25 units." and "1 unit is longer than 4 characters. Shorten it or change the mode." (one line per cause, one key), and `["TOO_LONG"]` for (f) (the unit is one grapheme but 5 UTF-16 units, over 4, as the backend counts it: item-reorder R2-S2 (i))
- **AND** in (g) the check finds nothing (U+1F600 U+1F600 is four UTF-16 units, within the limit) and one request is sent; the length is that of `String.length`, the backend's UTF-16 count
- **AND** each message stands under the text area of its entry with the alert icon and no `role="alert"`, the text area has `aria-invalid="true"` with the danger border and `aria-describedby` naming its lines, the typed text stays, "Save" is enabled with its idle label and the note keeps its text ("Unsaved changes", for a draft "Not saved yet")
- **AND** the hint length and the entry count are not checked by the client: the backend answers them (R2-S33), and the editor needs no message for 26 entries since "Add entry" is disabled at 25

#### Scenario: web-item-reorder/R2-S25 An entry needs 2 distinct units compared exactly, and a unit error comes first
- **GIVEN** a reorder item with unsaved changes (every other rule met), UI language `en`, and in a second run `ru`, one run for each text (a component test): (a) `go go` (`words`); (b) `go go go` (`words`); (c) `a b a` (`letters`); (d) `Go go` (`words`); (e) `go  go`, with two spaces (`words`); (f) the decomposed and the composed "é" with a space between them, `e\u0301 é` (`letters`); (g) `abcde abcde` (`letters`); (h) `only` (`words`); (i) the lines `go` and `go` (`sentences`)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent in (a), (b), (e) and (i), and the check returns `payload.entries[0].units` `["INVALID_FORMAT"]` with the message "Use at least 2 different units." («Нужно не меньше 2 разных элементов.») under the text area of that entry only
- **AND** in (c), (d) and (f) the check finds nothing and one request is sent (duplicates are allowed beside one distinct unit; the comparison is exact: no trim, no case folding, no normalisation, composed and decomposed "é" differ, as item-reorder R2-S7)
- **AND** in (g) only `["TOO_LONG"]` is returned (an entry with a unit over its limit is not compared) and in (h) only `["TOO_SHORT"]`, so no "different units" line is shown with another line of the same entry, as the backend skips the repeat check for an entry that has another units error

#### Scenario: web-item-reorder/R2-S26 More than 200 units in all stops the Save with a list-level message and no mark
- **GIVEN** a reorder item with unsaved changes in the mode `letters`, UI language `en`, and in a second run `ru`, one run for each filling (a component test): (a) eight entries of 25 letters (200 units in all); (b) seven entries of 25 letters and two entries of 13 letters (201 units in all, each entry valid, as item-reorder R2-S2 (h)); (c) the filling of (b) with the text of the first entry cleared
- **WHEN** the teacher presses "Save"
- **THEN** in (a) the check finds nothing and one request is sent, and the counter reads "Units in all entries: 200 of 200" in the muted look
- **AND** in (b) no request is sent and the check returns `payload.entries` `["TOO_LONG"]` only, with the message "Use at most 200 units in all entries." («Во всех заданиях допускается не больше 200 элементов.») under the "Add entry" row, which marks no control (so the footer banner "Some of the entered values are not valid." is shown, web-content-items R7-S13, with focus on "Save"); the counter reads "Units in all entries: 201 of 200" in the danger text colour with the alert icon
- **AND** in (c) the entry with no unit is marked as R2-S24 says and the total (176) is not over, so only that key is returned; and in a further run with an entry error and the total over 200 together both are shown at once and the banner is added (two keys, one mark)

#### Scenario: web-item-reorder/R2-S27 Everything the check finds is shown at once, and focus goes once to the first marked control, per case
- **GIVEN** a reorder item with unsaved changes in the mode `words` and the entries: 1 with a blank text; 2 with `go go`; 3 with `fine words`; 4 with a word of 101 letters and `a`; UI language `en`, in a second run `ru` (a component test), and in further runs the single faults alone: only entry 3 faulty (a blank text); only the total over 200 (R2-S26 (b))
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, and the check returns in one pass `payload.entries[0].units` `["REQUIRED"]`, `payload.entries[1].units` `["INVALID_FORMAT"]` and `payload.entries[3].units` `["TOO_LONG"]`, where the backend would answer in stages
- **AND** every message stands under its own text area at the same time, and focus goes once to the first marked control in document order: the text area of entry 1; in the run with only entry 3 faulty focus is on the text area of entry 3; no error summary takes focus
- **AND** no footer banner is shown in the first and second runs (as many controls are marked as there are keys: three), and in the run with only the total over 200 no control is marked, the message stands under the "Add entry" row, the banner is shown and focus is on "Save"

#### Scenario: web-item-reorder/R2-S28 One control carries one mark for one key, whatever the number of lines it shows
- **GIVEN** the item of R2-S24 (e) (one entry of 27 units of which "abcde" is over its limit) with unsaved changes and the mode `letters`, UI language `en` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the check returns one key `payload.entries[0].units` and the text area shows two lines (R2-S24 (e)), is the only control marked (`aria-invalid="true"` on it, once), and `aria-describedby` names both lines, in this order: the count line, then the unit line
- **AND** no footer banner is shown (one key, one mark), no message has `role="alert"` or is a live region, a control with no message has no `aria-invalid`
- **AND** a stubbed 400 for the same item (R2-S30) with two keys at the entry marks the same one control and adds the banner, since the count rule of web-content-items R7-S14 compares the marked controls with the keys

#### Scenario: web-item-reorder/R2-S29 A backend 400 is mapped to the control of its path and a message
- **GIVEN** a reorder item in the mode `letters` with three entries (the first with the text `a abcde`, so one unit over 4 characters at `units[1]`; the second with the 26 letters "a" to "z" without a space, so 26 units; the third with `a b`, two valid units) and unsaved changes, a component test with the `PATCH` answered by a stubbed 400 `VALIDATION_FAILED` with one error in turn (a state the client's own check never lets through, except where R2-S33 says it comes from the real backend), UI language `en`, and each again in `ru`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered with one error of those named below, one run for each
- **THEN** `payload.mode` `REQUIRED` shows "Choose a mode." («Выберите режим.») and `INVALID_FORMAT` shows "Choose one of the available modes." («Выберите один из доступных режимов.») under the mode group, with `aria-invalid` on its first radio only and `aria-describedby` naming the message on every radio of the group, and focus on that first radio
- **AND** `payload.entries[1].units` `REQUIRED` shows "Enter the units of this entry.", `TOO_SHORT` shows "Add at least 2 units.", `TOO_LONG` shows "An entry has at most 25 units." and `INVALID_FORMAT` shows "Use at least 2 different units." under the text area of entry 2 (marked and focused); `payload.entries[0].units[1]` `TOO_LONG` shows "1 unit is longer than 4 characters. Shorten it or change the mode." under the text area of entry 1 when the snapshot of the Save press holds one unit over the limit (the count is that of the snapshot)
- **AND** `payload.entries[1].hint` `TOO_LONG` shows "The hint is longer than 100 characters. Shorten it." («Подсказка длиннее 100 символов. Сократите её.») under the hint input of entry 2, which is marked and focused, and `.hint` `REQUIRED` shows the generic `fieldErrors.REQUIRED` under it
- **AND** `payload.entries[2].units` `TOO_LONG`, a key whose cause the snapshot does not hold (the third entry has 2 valid units), shows the generic `fieldErrors.TOO_LONG` under its text area, marked and focused; a message with no cause in the snapshot cannot be re-checked, so it stays until the next Save as the hint and mode messages do
- **AND** `payload.entries` `REQUIRED` and `TOO_SHORT` show "Add at least 1 entry." and `TOO_LONG` shows "Use at most 25 entries." when the snapshot holds more than 25 entries; otherwise it shows the line of each cap the snapshot is over (R2-S42), and "Use at most 200 units in all entries." when it is over neither (as here), under the "Add entry" row; a list-level message marks no control, so the footer banner "Some of the entered values are not valid." with `role="alert"` is added (web-content-items R7-S13)
- **AND** `payload.entries[1]` `REQUIRED` (a null entry) and `INVALID_TYPE`, `payload.entries[1].units` `INVALID_TYPE` and `payload.entries[0].units[0]` `REQUIRED` show the generic message `fieldErrors.<code>` (read through the key, not hard-coded) under the text area of that entry, `payload.entries[1].hint` `INVALID_TYPE` under the hint input, `payload.mode` `INVALID_TYPE` under the mode group and `payload.entries` `INVALID_TYPE` under the "Add entry" row; a code with no message of its own at a known path always falls back to `fieldErrors.<code>`
- **AND** in every run the typed texts and the chosen mode stay, the entry of the key is found from the payload the Editor snapshotted when the check ran at the Save press, and the control of the message is marked and, when it is the first marked one, focused

#### Scenario: web-item-reorder/R2-S30 A 400 with several unit keys of one entry marks one control and adds the banner
- **GIVEN** a reorder item in the mode `letters` with the entry `abcde fghij k` (the snapshot of the Save press holds two units over 4) and unsaved changes, UI language `en`, and in a second run `ru` (a component test with a stubbed `PATCH`; the client's own check would have stopped this Save, so the state is made by the stub)
- **WHEN** the `PATCH` is answered 400 `VALIDATION_FAILED` with `payload.entries[0].units[0]` `TOO_LONG` and `payload.entries[0].units[1]` `TOO_LONG`
- **THEN** one message "2 units are longer than 4 characters. Shorten it or change the mode." stands under the text area of entry 1, the one control marked and focused, and the footer banner "Some of the entered values are not valid." is shown in addition (two keys, one mark: web-content-items R7-S14, as the gap-fill precedent R10-S6)
- **AND** this is an accepted rare case recorded in design.md Risks: the check emits one key per entry, so it appears only for a response the client did not predict

#### Scenario: web-item-reorder/R2-S31 The check and a 400 read the same, and an error the Editor cannot place falls back to the banner
- **GIVEN** the Editor of R2-S1 over entries with the texts `go go` and `fine words`, mode `words`, and unsaved changes, UI language `en` (a component test), and in the placement runs two valid entries and the `PATCH` answered (a stubbed response) 400 `VALIDATION_FAILED`
- **WHEN** the teacher presses "Save" and the check returns `payload.entries[0].units` `["INVALID_FORMAT"]`, and in a second run the Editor is given the same `errors` object through its prop as a stubbed 400 would deliver it; in the placement runs the answer is `[{"field": "payload.entries[9].units", "code": "REQUIRED"}]` (an index the sent payload does not have), `[{"field": "payload", "code": "UNKNOWN_FIELD"}]`, `[{"field": "payload", "code": "INVALID_FORMAT"}]` and `[{"field": "payload.entries[0].units", "code": "REQUIRED"}, {"field": "payload.entries[0]", "code": "REQUIRED"}]` (two keys for one control)
- **THEN** the first two runs show the one message "Use at least 2 different units." under the text area of entry 1: the mapper reads only the `errors` prop and the snapshot, so the same keys and codes give the same messages
- **AND** in the first three placement runs the Editor shows no message for the key, no control is marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as web-content-items R7-S13 says
- **AND** in the two-keys-for-one-control run one control is marked for two keys and the banner is added beside its message (web-content-items R7-S14), focus on that control

#### Scenario: web-item-reorder/R2-S32 A 400 that arrives after an entry was moved or removed during the Save is mapped by the ids of the Save press
- **GIVEN** a reorder item with the entries A, B and C (valid) and unsaved changes, UI language `en`, a component test whose `PATCH` is held until released (a stubbed answer)
- **WHEN** the teacher presses "Save" (the check passes and the `PATCH` is sent, held), then while it is in flight presses "Remove entry 2" (B) and confirms "Remove entry" in its dialog, and then presses "Down: Entry 1" (the entries now read C, A), and then the `PATCH` is answered 400 `VALIDATION_FAILED` with `payload.entries[0].hint` `TOO_LONG` and `payload.entries[1].units` `INVALID_FORMAT`
- **THEN** the message "The hint is longer than 100 characters. Shorten it." stands under the hint input of A, which now is the second entry: the key `payload.entries[0].hint` is read against the snapshot of the Save press (A, B, C by their ids) and finds A by its id, so the moved entry keeps its message; that control is marked and focused
- **AND** the key `payload.entries[1].units` belongs to B, which the teacher removed in flight: its message goes with the entry and nothing is shown for it, so one control is marked for two keys and the footer banner is shown beside the message (web-content-items R7-S14)
- **AND** the typed texts and the moved and removed entries stay as the teacher left them, "Add entry", "Remove entry", "Up" and "Down" stay enabled while the `PATCH` is in flight, and no second request is sent

#### Scenario: web-item-reorder/R2-S33 A limit the client does not check comes back from the real backend
- **GIVEN** the real backend, the draft of R1-S5 open with the text `I like green apples`, UI language `en`, one run for each of two fillings of the hint: 101 letters "h"; 101 letters "я" (Cyrillic); each run on `desktop-chromium` (1280 CSS px), `phone-chrome` and `phone-safari` (360 CSS px)
- **WHEN** the teacher presses "Save"
- **THEN** the check finds no error (the client shows no length message for the hint and the field has no `maxlength`, so all 101 letters are in the field) and one `POST` is sent, and the answer 400 `VALIDATION_FAILED` gives `payload.entries[0].hint` `TOO_LONG`
- **AND** the message "The hint is longer than 100 characters. Shorten it." shows under the hint input, which is marked and focused, the typed text and the hint stay, and no footer banner is shown
- **AND** at 360 CSS px the page has no horizontal scroll, the message wraps inside its block, and the focused field is not hidden by the sticky footer or the tab bar

#### Scenario: web-item-reorder/R2-S34 Twenty-five blank entries keep the footer reachable, and 200 units are accepted by the real backend
- **GIVEN** a reorder draft brought to 25 entries by "Add entry" with every text blank, at 1280 CSS px and at 360 CSS px, against the real backend (the check stops the Save, so no request is made), UI language `en`; and a second draft in the mode `letters` with eight entries of 25 letters "a" to "y" (200 units in all)
- **WHEN** the teacher presses "Save" in the first draft, and in the second
- **THEN** in the first 25 messages "Enter the units of this entry." stand under the 25 text areas, no banner is shown (25 keys, 25 marked controls), focus is on the text area of entry 1, and no request is sent
- **AND** in the first the page has no horizontal scroll at 360 CSS px and "Save" stays reachable: the sticky footer keeps its place and the focused field is not hidden under it or under the tab bar (WCAG 2.4.11)
- **AND** after a failed Save, whatever the height of the first marked text area, the "Entry n" head of its entry and its whole focus ring are in the window (neither is cut by the window's top edge), and the head is above that text area
- **AND** in the second one `POST` is sent and answered 201, the counter reads "Units in all entries: 200 of 200", and the saved item shows eight entries of 25 chips with the count "25 of 25 units"

#### Scenario: web-item-reorder/R2-S35 A mode change that leaves more than 25 units in one entry marks that entry and says it like any other
- **GIVEN** the editor in the mode `sentences` over an item whose entry 1 holds the 26 letters "a" to "z" on one line without a space (one unit) and entry 2 holds `cat dog` on one line, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Letters (unscramble a word)"
- **THEN** entry 1 has 26 units, none over 4 characters: its text area carries `aria-invalid="true"` with the danger border and `aria-describedby` naming the one line under it, "An entry has at most 25 units." (Russian «В задании не больше 25 элементов.»), no unit line is shown (no unit is over its limit), no chip has the over-limit look, and its count reads "26 of 25 units" in the danger text colour with the alert icon (R2-S7 (h)); entry 2 shows nothing (its text has a space, so its units are "cat" and "dog", within the limits)
- **AND** the line under the mode group and the status read "Entry 1 does not fit this mode." (Russian «Задание 1 не подходит для этого режима.»), the status once, so the text says no more than that the entry does not fit and its own line says why; focus stays on the radio and nothing else changes
- **AND** the line of entry 1 is live as R2-S16 says: after the teacher deletes one letter the line, the mark and the line under the mode group go at once and the status keeps its text, and after the letter is typed again no message returns (the entry is no longer flagged), only the danger count; "Save" flags the entry again with the line of R2-S24 (c)

#### Scenario: web-item-reorder/R2-S36 A message about the units that Save reported goes when typing or a mode change fixes its cause
- **GIVEN** the editor in the mode `sentences` over an item whose entry 1 holds `I like tea` (one unit) and entry 2 holds two valid lines, UI language `en`, and in a second run `ru`; and in further runs an entry with a blank text, an entry `go go` (`words`) (a component test)
- **WHEN** the teacher presses "Save" (the check marks entry 1 with "Add at least 2 units." and focuses its text area), then checks "Words"; in the further runs after "Save" types `go` into the blank entry, and in the entry `go go` types ` go` and then deletes the last `go` and types `went`
- **THEN** after "Words" the chips of entry 1 are "I", "like", "tea" and its message and its `aria-invalid` mark are gone at once (the cause, one unit, is gone: a message that stays after the fix would be false), entry 2 shows nothing, the status is not written (no entry is affected by the cut), no line stands under the mode group, and focus stays on the radio "Words"
- **AND** in the blank entry "Enter the units of this entry." and its mark go when the first unit is typed (the cause is gone); a message of another kind does not take its place while the teacher types ("Add at least 2 units." is said by the next Save, R2-S24)
- **AND** in the entry `go go` the line "Use at least 2 different units." stays while the text is `go go go` (the cause remains) and goes with its mark when the text is `go go went`
- **AND** a mode change before typing does not drop a line whose cause remains: in a blank entry flagged by Save ("Enter the units of this entry.") and in an entry `a` in `words` flagged by Save ("Add at least 2 units."), after the teacher checks another mode the message and its mark stay while the cause remains (still no unit, still one unit) and go when the new cut or the typing removes the cause
- **AND** the rule is the one of D19: the lines about the units of an entry (missing, too few, too many, a unit over its limit, no 2 distinct units), whether found by the check, by a mode change or placed from a 400, follow the typing and the mode while the entry shows them; a line goes with the cause and a line of another kind never appears by typing

#### Scenario: web-item-reorder/R2-S37 A message about a hint or the mode stays until the next Save, as in the twins
- **GIVEN** the editor in the mode `words` over an item with entry 1 holding two lines, `I like tea` and `I like milk`, and a hint of 101 letters, UI language `en`, and in a second run `ru` (a component test with a stubbed `PATCH`), and the `PATCH` answered 400 `VALIDATION_FAILED` with `payload.entries[0].hint` `TOO_LONG` and `payload.mode` `INVALID_FORMAT` after "Save"
- **WHEN** the teacher shortens the hint to 100 letters, then checks "Sentences", then presses "Save" again and the `PATCH` is answered 200
- **THEN** after the answer 400 the hint input and the first mode radio are marked with their messages ("The hint is longer than 100 characters. Shorten it." and "Choose one of the available modes.", R2-S29); after the hint is shortened and after the mode is checked both messages and both marks are still shown, unchanged (a hint and the mode are not re-checked while typing, as in the twins)
- **AND** the next "Save" starts with no errors, so both are gone when the check passes and the `PATCH` is sent, and the line under the mode group and the status stay unwritten throughout (no unit is over a limit)

#### Scenario: web-item-reorder/R2-S38 The line under the mode group names the flagged entries, follows them and goes with the last
- **GIVEN** the editor in the mode `words` over an item with twelve entries, entries 3, 7 and 12 holding `I like green apples` and the others `cat dog`, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher checks "Letters (unscramble a word)", then deletes " green apples" from entry 7, then from entry 12, then from entry 3
- **THEN** after the mode change the line reads "Entries 3, 7 and 12 do not fit this mode." (Russian «Задания 3, 7 и 12 не подходят для этого режима.»: the numbers in ascending order, ordinary commas, the last two joined by "and" («и»), every flagged number named, none cut), after entry 7 "Entries 3 and 12 do not fit this mode." (Russian «Задания 3 и 12 не подходят для этого режима.»), after entry 12 "Entry 3 does not fit this mode." and after entry 3 the line is gone (no element with text stays)
- **AND** the status said "Entries 3, 7 and 12 do not fit this mode." once at the mode change and keeps that text while the line follows the typing (the line follows the flags, the status is a one-off per mode change), so the two differ after the first deletion; a mode change that flags nobody leaves no line and writes nothing
- **AND** the line stands under the mode group's instruction and before the first entry in the DOM, is no control, has no `aria-invalid`, no `role="alert"` and no live region, and adds no mark to the count of web-content-items R7-S14; an entry with only a missing-unit, too-few or repeated-unit message (R2-S24, R2-S25) is not named by it, and an entry that shows the line of a unit over its limit or of more than 25 units is, whether the Save check, a 400 or the mode change put it there

#### Scenario: web-item-reorder/R2-S39 10,000 characters in all pass, and 10,001 stop the Save with a counter and a list-level line
- **GIVEN** a reorder item with unsaved changes in the mode `sentences`, UI language `en`, and in a second run `ru` (a component test), one run for each filling: (a) 20 entries of 2 units, the first 250 Cyrillic letters "Я" and the second 250 letters "Ю", each entry with a hint of 100 letters (10,000 characters in the units, item-reorder R2-S12); (b) the filling of (a) with one more "Я" in the first unit (10,001, each unit within its limit)
- **WHEN** the editor is shown, and then the teacher presses "Save"
- **THEN** in (a) there is no characters counter, since hints are not counted, the check finds nothing and one request is sent
- **AND** in (b), already before "Save", a third counter stands after "Units in all entries: 40 of 200": "Characters in all entries: 10,001 of 10,000" («Символов во всех заданиях: 10 001 из 10 000», numbers formatted for the UI language), in the danger text colour with the alert icon (`--icon-size-small`), in tabular figures, with no live region and no `role`; "Save" and the text areas stay enabled
- **AND** in (b) after "Save" no request is sent, the check returns `payload.entries` `["TOO_LONG"]` only, and the one line under the "Add entry" row reads "Use at most 10,000 characters in all entries." («Во всех заданиях допускается не больше 10 000 символов.»), with U+00A0 between the number and «characters» («символов») in both languages; no control is marked, the footer banner "Some of the entered values are not valid." is shown and focus is on "Save", as in R2-S26

#### Scenario: web-item-reorder/R2-S40 The characters are those of the units as emitted, in UTF-16 code units
- **GIVEN** payloads that Save would send, mode `sentences` (a unit test of the check): (a) one entry of 20 units of 500 letters each, the first "a" and the others "b"; (b) the units of (a) and one more unit of one space; (c) one entry of 20 units of 250 emoji each, the first "😀" and the others "😃" (2 code units each); (d) the units of (c) and one more unit "a"
- **WHEN** the check runs on each
- **THEN** (a) and (c) give no error: each holds exactly 10,000, since whatever stands between two units is not counted, and an emoji outside the basic plane counts 2
- **AND** (b) and (d) give `payload.entries` `["TOO_LONG"]`: each holds 10,001, since a unit is not trimmed and a blank unit counts

#### Scenario: web-item-reorder/R2-S41 With both caps broken both lines show, and the characters counter goes once the total is back at the cap
- **GIVEN** a reorder item with unsaved changes in the mode `words` with eight entries of 25 words and a ninth entry of 2 words, each word 50 letters, "a" and "b" by turns (202 units, 10,100 characters), UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Save", then clears the text of the ninth entry, and then presses "Save" again
- **THEN** after the first "Save" no request is sent and two lines stand under the "Add entry" row, the units line first: "Use at most 200 units in all entries." and "Use at most 10,000 characters in all entries."; the units counter and the characters counter ("10,100 of 10,000") have the danger look, and no control is marked
- **AND** after the ninth entry is cleared (200 units, 10,000 characters) the characters counter is gone at once and the units counter reads "200 of 200" in the muted look, while both lines stay until the next "Save", as the units line does alone
- **AND** after the second "Save" both lines are gone and only the ninth entry shows its own message (R2-S24)

#### Scenario: web-item-reorder/R2-S42 A 400 `TOO_LONG` for the entries is read against the snapshot of the Save press
- **GIVEN** the snapshot of a Save press in the mode `sentences`, one run for each: (a) the filling (b) of R2-S39 (40 units, 10,001 characters); (b) 25 entries of 9 units of 50 letters each, "a" and "b" by turns (225 units, 11,250 characters); (c) two valid short entries; (d) 26 entries of 2 units of 200 letters, "a" and "b" (10,400 characters); UI language `en`, and in a second run `ru` (a component test with a stubbed answer, since the client's own check stops (a), (b) and (d))
- **WHEN** the answer is 400 `VALIDATION_FAILED` with `payload.entries` `TOO_LONG`
- **THEN** under the "Add entry" row (a) shows only "Use at most 10,000 characters in all entries."; (b) shows "Use at most 200 units in all entries." and then "Use at most 10,000 characters in all entries."; (c) shows only "Use at most 200 units in all entries."; (d) shows only "Use at most 25 entries."
- **AND** in every run no control is marked and the footer banner is shown (R2-S29)

#### Scenario: web-item-reorder/R2-S43 A change of the title only of a stored item over the cap is stopped in the client
- **GIVEN** a stored reorder item over the cap, as item-reorder R2-S16: mode `sentences`, 8 entries of 25 units of 500 letters, the first of each entry "a" and the others "b" (200 units, 100,000 characters), UI language `en` (a component test)
- **WHEN** the teacher changes only the title and presses "Save"
- **THEN** no request is sent, the line "Use at most 10,000 characters in all entries." stands under the "Add entry" row, the counter reads "Characters in all entries: 100,000 of 10,000", and the typed title stays

### Requirement: R3 The interactive view: select a unit, then place it

The `View` SHALL show each entry's units as native buttons in the order it receives them, an answer line above them and "Start again". A press on a unit appends it to the line, a press on a line unit takes it back, over its own state or, with `onAnswer`, the frame's `answer` (R5). Focus goes to a named control after each action, without scrolling after a pointer press, and one polite status says it. Letters mode shows large tiles, joined without spaces in the line.

#### Scenario: web-item-reorder/R3-S1 The view shows per entry an answer line, the hint, the units to choose from and "Start again"
- **GIVEN** a reorder content `{"mode": "words", "entries": [{"units": ["apples", "I", "green", "like"], "hint": "Say what Anna likes"}, {"units": ["books", "She", "reads"]}]}` (the units in the order the student receives them; a component test of the `View`), UI language `en`, content language `en`; in a second run the UI language `ru` with the units «яблоки», «Я», «зелёные», «люблю» and the hint «Скажи, что любит Анна»; in a third run one entry only; in a fourth run the units `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` with the hint `<b>h</b> **x**`; and in a fifth run the units `["go", "went", "go"]`
- **WHEN** the `View` is shown with no `answer`, `onAnswer`, `disabled` or `errors` prop
- **THEN** at the top stands one muted `--text-small` line, not live, "Select the words in the correct order. Select a word in your answer to take it back." (Russian «Выбирайте слова в правильном порядке. Чтобы вернуть слово, выберите его в своём ответе.»; the nouns follow the mode, R3-S10), and under it two groups (`role="group"`) named "Exercise 1" and "Exercise 2" («Упражнение 1», «Упражнение 2»), each a caption `--text-small`, weight 600, muted, `--space-section` apart; in the third run no group and no caption stand (the caption exists only with two or more entries)
- **AND** in each group, in this DOM order, which is the visual order: the answer line, an ordered list named "Your answer" («Ваш ответ») in a box (`--color-surface` fill, a `--border-width` `--color-divider` edge, `--radius`, `--space-group` padding, a minimum height that fits one unit of one line: the height of a one-line unit button (in the mode `letters` a tile) plus twice `--space-group` and twice `--border-width`, from existing tokens; the edge bounds the empty state and the minimum height; three nested bordered surfaces, the sunken preview box, this box and the unit buttons, occur only in the teacher's preview, and two on the student page) holding no item and the muted text "Your answer appears here." («Здесь появится ваш ответ.»); then the hint when the entry has one, as text under the line in `--text-base`, `--color-text-muted`, carrying the content language as `lang`, wrapping; then an unordered list named "Words to choose from" («Слова на выбор») with one item per unit, each holding a native `<button type="button">` named by the unit's text and nothing else (no suffix, no `aria-pressed`, no key handler), in the received order: "apples", "I", "green", "like"; then the quiet button "Start again" («Начать заново»), natively `disabled` while the line is empty and never absent
- **AND** the unit text is shown through the shared plain text component (wrapping anywhere), so in the fourth run the buttons' text nodes hold the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` and the hint shows `<b>h</b> **x**` as characters, and the markup has no `b`, `strong`, `a` or formula element made from them; the hint carries the content language as `lang`: the outline row (R1-S4), the chips (R2-S9) and the View show a unit's or a hint's text literally
- **AND** in the fifth run two separate buttons are named "go", told apart by their place in the list ("1 of 3" and "3 of 3" to a screen reader); the DOM holds no `data-*` attribute, no `correct` flag and no index that tells the correct order, and no live region besides the status of R3-S9

#### Scenario: web-item-reorder/R3-S2 A press on a unit appends it to the line, and the line follows the order of the presses
- **GIVEN** the `View` of R3-S1 (the first entry), UI language `en`
- **WHEN** the teacher presses "green", then "I"
- **THEN** after the first press "green" is no longer in the list "Words to choose from" ("apples", "I", "like" remain, in that order) and stands as the only item of "Your answer", as a native button of the same look as a unit of the bank, the text "Your answer appears here." is gone, and "Start again" is enabled
- **AND** after the second press the line reads "green", "I" (the order of the presses, not the received order) and the bank "apples", "like"
- **AND** no request is sent, nothing but the status of R3-S9 is announced, the hint and the other entry are unchanged, and the page does not scroll by the View's own doing

#### Scenario: web-item-reorder/R3-S3 After a pick focus goes to the unit that took its place, per case
- **GIVEN** the `View` of R3-S1 (the first entry, the bank "apples", "I", "green", "like"), each case on a fresh copy, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "I" (a middle unit of the bank); in another case "apples" (the first unit); in another case "like" (the last unit of the list, with others remaining)
- **THEN** after "I" focus is on "green" (the unit that took its slot, the next in the bank)
- **AND** after "apples" focus is on "I" (the next)
- **AND** after "like" focus is on "green" (there is no next, so the previous in the bank), and in no case is focus on `<body>` or on the pressed unit that has left the bank

#### Scenario: web-item-reorder/R3-S4 After the last unit of the bank is placed focus goes to the last unit of the line, not to "Start again"
- **GIVEN** the `View` of R3-S1 (the first entry) with "apples", "I" and "green" placed, so that only "like" is in the bank, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "like"
- **THEN** the bank is empty, the line reads "apples", "I", "green", "like", "Start again" is enabled and focus is on "like" in the line (the last unit of the answer line), never on `<body>`
- **AND** the status ends with "All words are placed." (R3-S9), and a further press on the focused unit takes "like" back (R3-S5): the focus rule keeps one more Enter or Space from reaching "Start again" and clearing the line (design.md records the other option and why it was not chosen)

#### Scenario: web-item-reorder/R3-S5 A press on a unit of the line takes it back, and focus goes to the unit that took its place, per case
- **GIVEN** the `View` of R3-S1 (the first entry) with all four units placed in the order "I", "green", "like", "apples", each case on a fresh copy, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "green" in the line (a middle unit); in another case "I" (the first); in another case "apples" (the last)
- **THEN** after "green" the line reads "I", "like", "apples", the bank holds "green" alone, the status reads "Taken back. 3 of 4 placed." and focus is on "like" in the line (the unit that took its place)
- **AND** after "I" the line reads "green", "like", "apples" and focus is on "green" in the line (the next)
- **AND** after "apples" the line reads "I", "green", "like" and focus is on "like" in the line (there is no next, so the previous), and in no case is focus on `<body>`

#### Scenario: web-item-reorder/R3-S6 Taking back the only unit of the line puts focus on the unit that returned to the bank
- **GIVEN** the `View` of R3-S1 (the first entry) with "green" placed alone, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "green" in the line
- **THEN** the line is empty again and shows "Your answer appears here.", the bank reads "apples", "I", "green", "like" ("green" returns to its own place, its slot in the received order), "Start again" is `disabled` again, the status reads "Taken back. 0 of 4 placed." and focus is on "green" in the bank (the unit that has just returned), never on `<body>` and never on the disabled "Start again"

#### Scenario: web-item-reorder/R3-S7 A taken-back unit returns to its own slot, and equal units are told apart by slot
- **GIVEN** the `View` of R3-S1 in its fifth run (`["go", "went", "go"]`), UI language `en` (a component test)
- **WHEN** the teacher presses the third button "go" (slot 3), then the first button "go" (slot 1), then takes back the first unit of the line (slot 3), then takes back the remaining unit of the line (slot 1)
- **THEN** after the two picks the line reads "go", "go" and the bank "went"; after the first take-back the bank reads "went", "go" (the slot 3 unit stands after "went", not before) and focus is on the remaining unit of the line, "go" of slot 1 (the next line unit, as R3-S5 says; the unit that returned is not the target while the line holds another unit); after the second take-back, of the only unit of the line (R3-S6), the bank reads "go", "went", "go" and focus is on the first button of the bank, the unit of slot 1 that has just returned
- **AND** the state is kept by the slot's position in the received list, never by the text, so two equal texts never exchange places by themselves and no pick is lost or doubled

#### Scenario: web-item-reorder/R3-S8 "Start again" clears the line, and focus goes to the first unit of the bank
- **GIVEN** the `View` of R3-S1 (the first entry) with "green" and "I" placed, and in a further run with all four units placed (the bank empty), UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher presses "Start again"
- **THEN** the line is empty and shows "Your answer appears here.", the bank reads "apples", "I", "green", "like" (every unit back in the received order), the status reads "Started again. 0 of 4 placed." and focus is on "apples" in the bank (moved before the button is disabled), never on `<body>` and never on the disabled "Start again"
- **AND** "Start again" is `disabled` after the press, so the empty line cannot be cleared twice, the hint and the other entries are unchanged, and the same holds in the further run with the empty bank

#### Scenario: web-item-reorder/R3-S9 One polite status says each action once, with the exercise number when there are several
- **GIVEN** the `View` of R3-S1 (two entries) and in a second run one entry, UI language `en`, and in a third run `ru` (a component test)
- **WHEN** the teacher places "green" in exercise 1, takes it back, places all four units of exercise 1, then presses "Start again" of exercise 1, and then places "books" in exercise 2
- **THEN** the View holds exactly one visually hidden status (`role="status"`, polite, always rendered, empty at mount), written once per action with texts that never contain a unit's text: "Exercise 1: Placed at position 1 of 4.", "Exercise 1: Taken back. 0 of 4 placed.", after the fourth unit "Exercise 1: Placed at position 4 of 4. All words are placed.", "Exercise 1: Started again. 0 of 4 placed." and "Exercise 2: Placed at position 1 of 3."; with one entry the same texts have no "Exercise n: " prefix (Russian «Выбрано: позиция 1 из 4.», «Возвращено. Выбрано 0 из 4.», «Все слова выбраны.», «Начато заново. Выбрано 0 из 4.», «Упражнение 1: Выбрано: позиция 1 из 4.»); the numbers go through `Intl.NumberFormat`
- **AND** the writer is the one the editors use: a text equal to the current text is written with one no-break space (U+00A0) after it so a screen reader says it again, proven by a unit test of the writer, and by a real case of the View in R3-S14 (a plain sequence of presses does not repeat a text, since a place, a take back and a start again alternate and their numbers differ, but a change of the entry's units drops its picks and keeps the status text, so the same place can follow)
- **AND** the status is not read at mount, and the visible instruction line is not live

#### Scenario: web-item-reorder/R3-S10 Letters mode shows large tiles and the line joined without spaces
- **GIVEN** the `View` over `{"mode": "letters", "entries": [{"units": ["t", "c", "a"]}]}`, and in a second run over `{"mode": "letters", "entries": [{"units": ["a", "ch", "t"]}]}`, and a words-mode content for comparison, UI language `en`, and in a second language run `ru` with the letters «т», «к», «о» (a browser test with computed styles at 1280 CSS px, and a component test)
- **WHEN** the teacher presses "c", then "a", then "t" in the first run, and "ch", "a", "t" in the second
- **THEN** each unit is a tile: `--text-large`, weight 600, centred, with a width and a height of at least `--control-height` (also for a unit of one narrow letter), and the line reads "cat" in the first run and "chat" in the second (the text of the line, read as one string, has no space between the units: letters mode joins them without spaces)
- **AND** the tiles stand `--space-adjacent` apart in the line (a word) and `--space-inline` apart in the bank, and in the words-mode comparison the units in the line stand `--space-inline` apart and the line text is read with a space between the units; the tiles never touch each other in either list
- **AND** the buttons keep the names of their letters, the focus rules of R3-S3 to R3-S8 hold unchanged, and no scenario here asserts how many tiles stand on a line
- **AND** the nouns follow the mode: in the letters runs the instruction line reads "Select the letters in the correct order. Select a letter in your answer to take it back." (Russian «Выбирайте буквы в правильном порядке. Чтобы вернуть букву, выберите её в своём ответе.»), the bank is named "Letters to choose from" («Буквы на выбор») and the status ends "All letters are placed." («Все буквы выбраны.»); in a `sentences` content they read "Select the sentences in the correct order. Select a sentence in your answer to take it back." (Russian «Выбирайте предложения в правильном порядке. Чтобы вернуть предложение, выберите его в своём ответе.»), "Sentences to choose from" («Предложения на выбор») and "All sentences are placed." («Все предложения выбраны.»); the word "units" is not shown to a student

#### Scenario: web-item-reorder/R3-S11 The units wrap by a rule read from the DOM, touch targets stay large, and nothing overflows
- **GIVEN** a reorder content with twelve short words, a word of 100 letters with no space and a sentence of 500 characters (modes `words` and `sentences`), and a content in the mode `letters` with eleven letters, in the preview box at 360 CSS px (box 312), and on `desktop-chromium` at 1280 (tree shown, box 527), 1440 (tree shown, 616), 1440 (tree hidden, 427.5), 1600 (tree shown, 395.5) and 1920 (tree shown, 555.5) CSS px, on the lesson preview page at 1280 CSS px, and on the student page at 360 and 1280 CSS px (item column 336 and 640), in `en` and in `ru` (a browser test)
- **WHEN** the `View` is shown, with the whole bank, and again with a part of the units placed
- **THEN** in every run the bank and the answer line are wrapping rows of content-sized buttons: buttons on one line are `--space-inline` apart (`--space-adjacent` in the letters line), buttons on different lines are at least that far apart vertically, no button overlaps or touches another, and every button's right edge is inside the content box of its list
- **AND** every unit button is at least `--control-height` high (40 CSS px with a fine pointer, 44 with a touch pointer, also for a wrapped text of several lines) and "Start again" is too; a unit of 100 letters or of 500 characters wraps inside its own button (the text wraps anywhere, is never clamped and never wider than its button), the hint wraps, and no list and no page has a horizontal scroll (at 360 CSS px too, web-client R7)
- **AND** the line box keeps its minimum height when it is empty and when it holds units (the controls under it do not jump on the first pick), the hint stands under the line, the bank `--space-group` under that and "Start again" `--space-group` under the bank, with exercises `--space-section` apart
- **AND** the rule is the same at every width: no container query, no width threshold and no multi-column layout exist, so a phone of 430 CSS px or less never gets one; no scenario asserts the number of lines or of buttons per line, and none asserts how the preview box (312 at 360) wraps against the student column (336), which differ

#### Scenario: web-item-reorder/R3-S12 The look of a unit button: idle, hover, focused, pressed and the disabled "Start again"
- **GIVEN** the `View` of R3-S1 in the preview at 1280 CSS px with one unit placed (a browser test with computed styles)
- **WHEN** the buttons are measured, one is hovered with a pointer, one is focused with the keyboard and one is pressed
- **THEN** an idle unit button has the `--color-surface` fill, a `--border-width` `--color-control-border` border, the radius `--radius`, `--text-reading`, the text colour `--color-text`, a minimum height of `--control-height`, `--space-group` padding and `touch-action: manipulation`, the look of the matching items (web-item-matching R3) and of a unit in the line alike
- **AND** under a pointer the border of a unit button is `--color-text-muted` (only under `@media (hover: hover)`), the keyboard focus ring (2px with the offset of 2px) is complete, lies in the gap and never touches a neighbouring button, a pressed button shifts no layout, and the colour changes are not animated under `prefers-reduced-motion`
- **AND** "Start again" has the quiet button look with the word only (no icon, not the unit look), and while the line is empty it is natively `disabled` with the disabled opacity and `cursor: not-allowed`, and enabled otherwise

#### Scenario: web-item-reorder/R3-S13 The keys are the browser's: Enter and Space on a button, and one more Enter never clears the line
- **GIVEN** a browser test on Linux Chromium at 1280 CSS px on `desktop-chromium` (the key run is skipped with `test.skip` on `phone-chrome` and `phone-safari` and on any WebKit run) over the `View` of R3-S1 in the preview (the first entry), UI language `en`
- **WHEN** the teacher puts focus on the last enabled control before the preview (a footer control) and presses Tab, then presses Enter four times from "apples", then Enter a fifth time, then Space on a unit of the line, then Escape
- **THEN** the Tab order is the DOM order: the units of the line when there are any, then the units of the bank, then "Start again"; the first Tab from the last footer control reaches "apples" (the footer controls stand between the editor and the preview in the DOM)
- **AND** each Enter places the focused unit and focus moves as R3-S3 and R3-S4 say, so four Enters place "apples", "I", "green", "like" in the received order and leave focus on "like" in the line; the fifth Enter takes "like" back (focus on "green" in the line, R3-S5), and Space on a unit of the line takes that unit back as a click does
- **AND** Escape does nothing of the page's (no dialog, no request, no submit, since the preview is outside the editor form), and the page has no key handler of its own on the buttons

#### Scenario: web-item-reorder/R3-S14 The picks are kept by slot while an entry's units are unchanged, and without `onAnswer` the controlled props are ignored
- **GIVEN** the `View` of R3-S1 with "green" placed in exercise 1 and "books" in exercise 2, then rendered again with the hint of the first entry changed, then with the units of exercise 2 changed, then with the units of exercise 1 changed (one unit's text), then with the same units in another order, then with `answer`, `disabled` and `errors` props given and no `onAnswer` (a component test)
- **WHEN** the content changes as said, and a unit is pressed in the last run
- **THEN** after the hint change both picks stay; after the change of exercise 2 the pick of exercise 1 stays and exercise 2 is empty again; after the change of exercise 1 its line is empty again (its list of received units changed, so a slot no longer names the same unit) and the pick of exercise 2 stays if its units are unchanged
- **AND** a change of order of an entry's received units drops that entry's picks too, and re-rendering with an equal content changes nothing
- **AND** without `onAnswer` the controlled props are ignored and the `View` works on its own state: a press changes the picks, `disabled` does not disable the buttons and `errors` marks nothing; with `onAnswer` the `View` is controlled (R5)
- **AND** in a further run with "green" placed in exercise 1 (the status reads "Exercise 1: Placed at position 1 of 4.") and then the text of one unit of exercise 1 changed, the picks of exercise 1 are dropped and the status keeps its text; placing a unit again at position 1 writes the equal text "Exercise 1: Placed at position 1 of 4." with one no-break space (U+00A0) after it, so a screen reader says it again

#### Scenario: web-item-reorder/R3-S15 Several entries are independent exercises with their own lines, focus and "Start again"
- **GIVEN** the `View` of R3-S1 with its two entries, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the teacher places all three units of exercise 2 ("books", "She", "reads") and then presses "green" of exercise 1
- **THEN** after the last unit of exercise 2 focus is on the last unit of exercise 2's line (R3-S4), never in exercise 1; the line and bank of exercise 1 are unchanged by it; "Start again" of exercise 2 is enabled and "Start again" of exercise 1 was `disabled` until the press of "green"; the lists of exercise 1 are named "Your answer" and "Words to choose from" inside the group "Exercise 1", and those of exercise 2 inside the group "Exercise 2", so a reader that lists groups hears which exercise each belongs to
- **AND** a press in exercise 1 moves focus within exercise 1 by R3-S3, the status carries "Exercise 1: " and "Exercise 2: " by R3-S9, and each entry has its own "Start again" that clears its own line only

#### Scenario: web-item-reorder/R3-S16 Content with no usable entry shows the muted line, and a corrupt shape never throws
- **GIVEN** the `View` (a component test), UI language `en`, over: `{"mode": "words", "entries": []}`; `{}`; `null`; an entry with one unit between two good entries; an entry whose `units` is `"x"`; entries holding `null`; an entry whose units hold `null`, `5` and a blank string beside two good ones; and `{"mode": "paragraphs", "entries": [{"units": ["a", "b"]}]}`
- **WHEN** it is shown
- **THEN** the first three show the muted line `items.editor.preview.empty` and no group, list or button, and the fourth to the seventh show only the entries that have at least 2 usable units (the non-string and blank units are left out of their entry), the caption "Exercise n" following the entries that are shown
- **AND** the last reads its mode as words (the units are buttons of the words look), and no case throws

#### Scenario: web-item-reorder/R3-S17 A focus move after a pointer press does not scroll the page
- **GIVEN** the `View`, local and in a second run controlled by a parent that stores the value (a component test that records the arguments of each `focus` call), and a student's lesson page on `phone-chrome` and `phone-safari` at 360 CSS px with a reorder item taller than the window, some units placed but not the first of the received order (so it is the first of the bank), scrolled so that "Start again" is in view and that first bank unit is wholly above the window (a browser test against the real backend)
- **WHEN** a unit is placed, taken back and "Start again" is pressed, once by a pointer (a click or a tap) and once by a key press
- **THEN** after a pointer press the focus call of R3-S3 to R3-S8 carries `preventScroll: true`, and after a key press it does not, so the browser may scroll the target into view
- **AND** on the phone a tap on "Start again" puts focus on that first unit of the bank, which is still wholly above the window, as it was before the tap: the focus call did not scroll it into view

### Requirement: R4 The picker, the preview and the pages

The picker SHALL list "Ordering" after "Matching" in the group "Order and match". The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, and the picks are lost on Discard and on another item. On the student page the `View` sits in the answer frame, with "Send" (R5, R6).

#### Scenario: web-item-reorder/R4-S1 The picker lists "Ordering" after "Matching" in the group "Order and match"
- **GIVEN** the lesson page of a course with no target language, with the application's registry, at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` (a browser test and a component test over the registry)
- **WHEN** the teacher presses "Add item"
- **THEN** the group "Order and match" («Порядок и соответствие») lists "Ordering" (600, with the muted line "The student puts words, sentences or letters in order.", Russian «Расстановка по порядку» with «Ученик расставляет слова, предложения или буквы по порядку.») after "Matching" (600, with its muted line), each a native button with its type icon, `tReorder` for "Ordering", and the entries after "Ordering" are those of web-content-items R2-S2; the groups "Material", "Gaps" and "Questions" are as web-content-items R2-S2 says, "Questions" with its four entries
- **AND** at 360 CSS px the inline panel has no horizontal scroll and no clipped name or description in either language, and a pick of "Ordering" opens the draft of R1-S5 and sends nothing
- **AND** the Tab order through the picker is that of web-content-items R2-S20

#### Scenario: web-item-reorder/R4-S2 The preview follows the typed entries and keeps the picks while an entry's units are unchanged
- **GIVEN** a selected reorder item with the entries of R2-S1, in the editor at 80rem and wider (a component test, the preview delay passed), with "green" picked in exercise 1 of the preview
- **WHEN** the teacher types in the hint of entry 1, then changes the text of entry 2, then adds a word to entry 1, then checks "Letters (unscramble a word)", then presses "Down: Entry 1", and then clears the text of entry 2
- **THEN** after the preview delay the preview shows the current entries as `project` gives them (R1-S2): the hint change keeps the pick (the units are unchanged), the change of entry 2 keeps the pick of exercise 1, the added word drops the pick of exercise 1 (its list changed), the mode change shows the units in the letters look with no picks, and "Down" swaps the exercises so that the picks stay only where the entry at an index still has the same received units
- **AND** the entry cleared to under 2 units is left out of the preview, the caption "Exercise n" follows the entries shown, and the preview never shows the stored (correct) order of an entry with at least 2 distinct units (R1-S2)
- **AND** the preview holds no result, no mark and no Send; the shuffle of the preview may differ from the student's

#### Scenario: web-item-reorder/R4-S3 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected reorder item whose entries have every text cleared by the teacher, in a second run one complete entry and one entry with one unit, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box and no group, the second shows the one complete entry only (with no caption), and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a pick made, the picks are cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another reorder item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-reorder/R4-S4 The lesson preview page shows the exercises and sends nothing
- **GIVEN** a lesson with a reorder item of two entries (the mode `sentences`), a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher places a unit in each exercise, takes one back and presses "Start again"
- **THEN** the item shows its title when it has one, the instruction line, and each exercise with its line, hint, units and "Start again" in the reading column, the units in the order `project` gives them, and the page mounts the `View` for this type where it showed "This item cannot be shown yet." before
- **AND** no request is sent for the presses, nothing but the hidden status of R3-S9 is announced, there is no form and no button of the item besides the unit buttons and "Start again", and the DOM holds no `data-*` attribute that tells the correct order

#### Scenario: web-item-reorder/R4-S5 A student sees the answer form with the exercises and Send
- **GIVEN** the application's registry and a student's lesson page holding a reorder item (its `content` the student's shape `{"mode": "words", "entries": [{"units": [...], "hint": ...}, ...]}` as the backend gives it, the units already shuffled, and in another item the mode `letters`), a theory item and an item of an unregistered type, in a component test over a stubbed lesson in `en` and in `ru`, and a browser test at 360 CSS px (the phone projects set the viewport to 360) and at 1280 CSS px (the item column measured in this change: 336 CSS px at 360 and 640 at 1280)
- **WHEN** the page is shown and the student places and takes back units
- **THEN** each reorder item is one form that shows its units in exactly the order received (the `View` never shuffles or sorts them), the line, the hint, "Start again" and one "Send" button (web-student-content R4-S1), since its entry has an `AnswerResult`; the picks are shown in the line, and no request is sent for them
- **AND** the wrap follows the rule of R3-S11 read from the DOM in the run, with no horizontal scroll, and no scenario asserts a wrap count
- **AND** since #537 the student sees the answer form with "Send"; the line "This item cannot be shown yet." is not shown for this type, the unregistered item keeps its muted line and the theory item is shown as usual

### Requirement: R5 The student sends a reorder answer

On the student page the `View` of `reorder` SHALL be controlled by the answer frame over `string[][]`: per entry the placed unit texts in line order. "Send" sends `{answer: value}` once every entry holds all of its units; else each incomplete entry's answer box is marked with its message, the first takes focus and nothing is sent. A 400 at `answer[i]` shows at entry `i`.

#### Scenario: web-item-reorder/R5-S1 The controlled View shows the answer and reports the fitted value
- **GIVEN** the `View` of the content `{"mode": "words", "entries": [{"units": ["apples", "I", "green", "like"]}, {"units": ["books", "She", "reads"]}]}` (a component test) with `onAnswer`, `disabled` false, `errors` `{}` and `answer` `[["I", "like"], []]`, UI language `en`, in a second run `ru`; in further runs `answer` missing, `[null, ["She"]]`, `[["I", "I", "nope", "like"]]`, `"x"`, and `[["I"], [], ["x"]]`
- **WHEN** it is shown, and in the first run the student presses "green" with a parent that keeps `answer` as it is, and then with a parent that stores what `onAnswer` gives
- **THEN** exercise 1's line reads "I", "like" and its bank "apples", "green", exercise 2's line is empty, from `answer` alone, and no `onAnswer` call and no status text is made on mount, since the value already fits
- **AND** the press calls `onAnswer` once with `[["I", "like", "green"], []]`; with the static parent the line still reads "I", "like", with the storing parent it reads "I", "like", "green"
- **AND** a value that does not fit is reported once on mount as one list of texts per entry: missing and `"x"` give `[[], []]`; `[null, ["She"]]` gives `[[], ["She"]]` (a `null` entry is `[]`, a partial list stays); `[["I", "I", "nope", "like"]]` gives `[["I", "like"], []]` (a text with no free unit is dropped); `[["I"], [], ["x"]]` gives `[["I"], []]`; so a first "Send" never posts `{answer: undefined}`
- **AND** without `onAnswer` the `View` keeps its own picks as R3-S14 says

#### Scenario: web-item-reorder/R5-S2 Send sends the placed texts of each entry in line order
- **GIVEN** a lesson with a reorder item of the content of R5-S1 and every unit of both entries placed (a component test over stubbed requests, and Playwright against the real backend), UI language `en` and in a second run `ru`; and, for Tab, Enter and Space, a Playwright keyboard test on the same item that starts with one unit of each entry placed, so that line units, bank units and "Start again" are all there
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": [["I", "like", "green", "apples"], ["She", "reads", "books"]]}` for that order of presses: one list per entry, the texts in line order, never slots or indexes, and the entry has no `answerBody`
- **AND** the 200 is followed by one `GET .../answers`, no request is sent for another item, and with the real backend the answer is stored and read back as the same value; an item with one entry sends a list of one list
- **AND** Tab visits, per entry, the units of the line, the units of the bank and "Start again", then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send"); messages, rows and live regions are no tab stops
- **AND** Enter and Space on a unit act as a press and never send the form; only "Send" sends it

#### Scenario: web-item-reorder/R5-S3 Incomplete entries stop the send and every one is marked
- **GIVEN** a reorder item with three entries in the mode `words`: entry 1 partly placed, entry 2 with every unit placed, entry 3 with none; a log of every request; UI language `en`, in a second run `ru`; in further runs an item with one entry and nothing placed, and an entry `["go", "go", "went"]` with "go", "went" placed (a component test; the border in a browser test); and the entry's `check` in a unit test over content with the units `["go", "went", "go"]` and the values `["go", "go", "went"]`, `["went", "go", "go"]`, `[]`, `["go", "went"]`, `["go", "went", "went"]`, `["go", "go", "went", "go"]`, a `null` entry and a missing entry
- **WHEN** the student presses "Send" from the keyboard (Tab to it, then Space)
- **THEN** no request is sent; the answer boxes of entries 1 and 3 are each a `role="group"` named "Your answer" («Ваш ответ») with `tabindex="-1"`, `aria-invalid="true"`, the strong danger border (`--border-width-strong`, `--color-danger-text`, the padding reduced by one border width, so neither the text nor the height of the box changes) and `aria-describedby` naming the message of their entry; entry 2 is not marked
- **AND** each message reads "Place all the parts." (Russian «Расставьте все части.», no number, the same in every mode), with the alert icon and no `role="alert"`, below the box and the hint inside its exercise
- **AND** focus is on the answer box of entry 1, the first marked one in document order, with its focus ring; Enter there places nothing and sends nothing; "Send" stays enabled with its label, no banner is shown, the live regions are not written and the lines and banks stay as they were
- **AND** the mark sits on the box whatever the bank holds: full (nothing placed), partly emptied or empty; no unit button carries `aria-invalid`
- **AND** `check` returns `REQUIRED` for the index of every entry whose value does not equal its units as a multiset (`[]`, `["go", "went"]`, `["go", "went", "went"]`, the four texts, `null`, missing) and nothing for `["go", "go", "went"]` and `["went", "go", "go"]`, so no body that the backend would refuse at `answer[i]` is sent

#### Scenario: web-item-reorder/R5-S4 A change of an entry's line clears its mark only, and the next send checks everything again
- **GIVEN** an item of three entries after a failed send with all three marked
- **WHEN** the student places one unit in entry 1 (still incomplete), takes a unit back in entry 2, leaves entry 3, and presses "Send" again
- **THEN** after the press in entry 1 its box has no `aria-invalid`, no `aria-describedby`, no danger border and no message, while entries 2 and 3 stay marked; the change in entry 2 (also by "Start again") clears entry 2 only; no request is sent by the presses
- **AND** the second send finds the entries still incomplete, sends nothing, marks them again, also when the codes are the same as before, and focuses the box of the first of them, with no banner "The answer could not be sent. Try again."
- **AND** the same holds for a message from a 400 (R5-S6): it goes when its entry's line changes
- **AND** once every entry holds all of its units the next "Send" sends the value (R5-S2)

#### Scenario: web-item-reorder/R5-S5 While busy or held the units are disabled and focus comes back
- **GIVEN** a reorder item with every unit placed in one entry and, in a further run, a partly emptied bank shown by a component test of the `View` given `onAnswer` and `disabled`; the `PUT` held, in a second run the re-read held, and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Send", and a second submit is dispatched in code while the first is in flight
- **THEN** every unit button of every line and bank and every "Start again" is natively disabled with `--opacity-disabled` and `cursor: not-allowed` and no change of border under a hover (a browser test with computed styles), "Send" reads "Sending…" (Russian «Отправка…») with its width kept, and one `PUT` only is sent
- **AND** after the re-read the units are enabled again in the same lines, and focus is on "Send", never on `<body>`; the third run shows every unit and "Send" natively disabled and a press sends nothing

#### Scenario: web-item-reorder/R5-S6 A 400 at an entry is shown at that entry, a 400 at the answer is the changed item
- **GIVEN** a reorder item with two entries, every unit placed (both banks empty), and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[1]", "code": "INVALID_TYPE"}]`, in a second run `[{"field": "answer[1]", "code": "TOO_SHORT"}]`, in a third run `answer[1]` `TOO_LONG`, in a fourth `answer[1]` `NO_SUCH_CODE`, in a fifth `[{"field": "answer", "code": "TOO_SHORT"}, {"field": "answer[0]", "code": "INVALID_FORMAT"}]` (a component test; with the real backend the teacher rewords a unit after the page loaded, which gives INVALID_FORMAT at that `answer[i]`), UI language `en` and `ru`
- **WHEN** the student sends
- **THEN** in the first run both answer boxes are marked as R5-S3 says, each with "This order is not valid. Reload the lesson and place the parts in order again." (Russian «Этот порядок недопустим. Загрузите урок заново и снова расставьте части по порядку.»), focus is on the first box, and the lines stay
- **AND** the second and third runs show the text of `fieldErrors.TOO_SHORT` and `fieldErrors.TOO_LONG` alone under entry 2, and the fourth shows the not-valid text of the first run, never the raw key
- **AND** the fifth run shows the frame's danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no entry marked (web-student-content R4-S16), and focus stays on "Send"
- **AND** the marks and messages are cleared when the next send starts, and an `answer[i]` at or past the entry count marks nothing (web-student-content R4-S17)

#### Scenario: web-item-reorder/R5-S7 Equal units keep their slots in the controlled View, and a change of units refits the value
- **GIVEN** the `View` with `onAnswer` over a parent that stores what it gives (a component test), one entry `["go", "went", "go"]`, UI language `en`; and in a further run a stored `answer` `[["went", "go"]]` from outside
- **WHEN** the steps of R3-S7 are made (the third "go", then the first "go", then both taken back), and in the last step of a further run the content changes so that the entry's units are `["goes", "went", "go"]` while "go", "go" are placed
- **THEN** the line, the bank and the focus after every press are those of R3-S7: the echo of the View's own report never moves a unit to another slot
- **AND** the stored `[["went", "go"]]` shows the line "went", "go" and one "go" in the bank, each text taking the lowest free place that holds it in the received order
- **AND** after the change of units the line keeps the one "go" that is still a unit, `onAnswer` is called once with `[["go"]]`, and the status keeps its text

#### Scenario: web-item-reorder/R5-S8 A missing item, a locked answer, a too large body and any other failure are the frame's banners
- **GIVEN** a reorder item with every unit placed and a `PUT` answering 404 (the re-read of the lesson answering 404 in the first run and 200 in the second), 409 `HOMEWORK_LOCKED`, 413 `FILE_TOO_LARGE`, 500 and a network failure; and in a further run a corrupt content with no usable entry (`{"mode": "words", "entries": []}`)
- **WHEN** the student sends
- **THEN** each outcome is the one web-student-content R4-S12 and R4-S13 give, the lines stay, no entry is marked, and the banner clears when the next send starts
- **AND** the corrupt content shows the muted empty line of R3-S16 and "Send", `check` returns nothing and never throws, and "Send" sends `{"answer": []}`, after which the frame's flow applies to whatever the response is

#### Scenario: web-item-reorder/R5-S9 The messages and Send fit a phone in English and Russian
- **GIVEN** a reorder item of 25 entries, among them a unit of 100 letters with no space, nothing placed, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend)
- **WHEN** the student presses "Send"
- **THEN** the 25 messages stand in their exercises and wrap, none is clipped, and the page has no horizontal scroll
- **AND** focus is on the first answer box, its ring whole and not hidden by the tab bar (WCAG 2.4.11), and "Send" is full width and not hidden when focused

#### Scenario: web-item-reorder/R5-S10 With a parent that stores the value, focus, status and "Start again" hold per case
- **GIVEN** the `View` of the content of R5-S1 with `onAnswer` over a parent that stores what it gives (a component test), exercise 2 holding "She", each case on a fresh copy, UI language `en`
- **WHEN** in exercise 1 the presses of R3-S3, R3-S4, R3-S5, R3-S6 and R3-S8 (the last also with the bank empty) are made, each from the line that scenario names
- **THEN** after every press the line, the bank and the focus are those the named scenario gives, and focus is never on `<body>`
- **AND** the status reads the text of R3-S9 for the action with the prefix "Exercise 1: ", with "All words are placed." after the last bank unit
- **AND** each press calls `onAnswer` once with a value whose second list is still `["She"]`; "Start again" of exercise 1 gives `[[], ["She"]]`, reporting only its own entry as `[]`, and the line of exercise 2 stays

### Requirement: R6 The result and the stored answer of a reorder item

After a send and after a reload a reorder item SHALL show its stored order in the lines and its result under "Check": the item result once and no rows. Each exercise is marked as a whole on its answer box (web-student-content R5), a wrong one followed by "Right answer: <units>". Nothing is marked when `marks`, `acceptedAnswers` or `answer` do not line up with the entry count, for a `null` entry or for a changed item. The teacher's results page keeps a row per entry.

#### Scenario: web-item-reorder/R6-S1 A correct result has a labelled row for every entry
- **GIVEN** a reorder item of one entry in the mode `words`, answered `[["I", "like", "green", "apples"]]` with the result `correct`, `marks` `["correct"]` and `acceptedAnswers` `[["I", "like", "green", "apples"]]`, content language `en`, UI language `en`, in a second run `ru`, and in a further run two entries (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per exercise" («Результат по упражнениям»): each exercise's answer box is marked correct (a `--border-width-strong` `--color-success-text` border, the `--color-success-background` fill and inside the box the `right` icon at `--icon-size-small`, `aria-hidden`), the box's description the hidden word "Correct", no unit button is marked and no "Right answer" is shown
- **AND** the item result word is the only visible word of the result, and no mark is a tab stop: after the View's controls the only stop is the frame's "Answer again"
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per exercise" («Результат по упражнениям») with one row per entry: the `right` icon (`aria-hidden`), the visually hidden word "Correct", the label "Exercise 1" («Упражнение 1»), shown also when the item has one entry, and "Your answer: I like green apples" (Russian «Ваш ответ: I like green apples»), the units in a span with the content language as `lang`
- **AND** there a correct row has no "Right answer" line and no row is a tab stop, and with two entries the rows read "Exercise 1" and "Exercise 2" in entry order

#### Scenario: web-item-reorder/R6-S2 A wrong entry shows the right order, joined as the View shows it
- **GIVEN** a reorder item in the mode `words` answered `[["I", "green", "like", "apples"], ["She", "reads", "books"]]` with `marks` `["wrong", "correct"]` and `acceptedAnswers` `[["I", "like", "green", "apples"], ["She", "reads", "books"]]`; in a second run the mode `letters` answered `[["a", "ch", "t"]]`, wrong, with `[["ch", "a", "t"]]`; in a third run the units `<b>x</b>`, `**a**`, `$$a$$`, `[l](u)`; and in a fourth run a stored `answer` `[null, ["She", "reads", "books"]]` with `marks` `["wrong", "correct"]` (another API client)
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page, under "Not correct" («Неверно») and with no list, the box of exercise 1 is marked wrong (the danger tokens and the `wrong` icon) and followed, under the box and its hint, by the muted "Right answer: I like green apples" (Russian «Правильный ответ: I like green apples»), and the box of exercise 2 is marked correct with no right answer
- **AND** letters are joined with no space, also for a unit longer than one character, so the second run reads "Right answer: chat" under its box, and the third run shows the characters literally, with no `b`, `strong`, `a` or formula element
- **AND** in the fourth run exercise 1 has an empty line, no mark and no right answer, exercise 2 is marked correct, and "Result of your previous answer" is shown
- **AND** in the `AnswerResult` of the teacher's results page the first row has the `wrong` icon, the hidden word, "Exercise 1", "Your answer: I green like apples" and the muted "Right answer: I like green apples", and the second the `right` icon and no right answer; the letters read "Your answer: acht" and "Right answer: chat", as the line of R3-S10 reads; the third run shows the characters literally; and in the fourth run the first row has its label and the right answer and no "Your answer" line

#### Scenario: web-item-reorder/R6-S3 Sentences stand one per line in the rows
- **GIVEN** a reorder item in the mode `sentences` answered in a wrong order, content language `en`, UI language `en`, in a second run `ru` (a component test, and a browser test at 1280 and 360 CSS px)
- **WHEN** the result is shown
- **THEN** on the lesson page each sentence of the right order stands on a line of its own after "Right answer:", with no number and no bullet, in spans with the content `lang`, a space between the spans, so the box's description never runs two sentences together
- **AND** on the teacher's results page under "Your answer:" each sentence of the sent order stands on a line of its own, and under "Right answer:" each sentence of the right order, in the same way, and the rows of the other types are unchanged
- **AND** in both places a long sentence wraps and is never clipped, the next one starts on a new line, and the markup is phrasing content only (no list and no `div` inside a `p`)

#### Scenario: web-item-reorder/R6-S4 After a result the lines stay editable, and a new send replaces the rows
- **GIVEN** the item of R6-S2 (first run) shown with its result, and in a further run an entry whose units are `["a", "b", "a"]`
- **WHEN** the student presses "Start again" in exercise 1, places the units in another order, then makes the checked order again, takes the last unit back and places it again, and then makes another order and presses "Check"
- **THEN** every press that changes the line of an exercise removes its mark and right answer at once, with no reserved space, while exercise 2 keeps its mark; moving focus changes no mark
- **AND** when the line holds the checked texts in the checked order again, the mark and right answer are back with no request; units are compared by text, so in the further run two equal units that changed places give the same order; the item result does not change, the live region of the frame is not written, and "Check" keeps its label and is enabled
- **AND** while some line differs "Result of your previous answer" is shown, and the unit buttons carry no result mark, icon or colour
- **AND** the second `PUT` carries the new order, the old result block stays with `aria-busy="true"` while it is held, exercise 2 keeps its mark, and after the re-read the item result and all marks and right answers come from it and the result word is announced

#### Scenario: web-item-reorder/R6-S5 Rows that do not line up are not drawn
- **GIVEN** `reorder` over content with two entries (component and unit tests, one case per row): `marks` null; of one element; not an array; `["correct", 5]`; `acceptedAnswers` of three lists; `[["a"], "b"]`; checked `answer` of one element; `answer` null; all of them null; and in further cases `answer` `[null, "x"]` with good marks and lists
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** neither throws; in every case where `marks`, `acceptedAnswers` or `answer` do not line up with the two entries the `AnswerResult` renders nothing and the `View` marks no box, so the item result line stands alone
- **AND** with `answer` `[null, "x"]` the `AnswerResult` draws both rows with their labels and no "Your answer" line, and the `View` marks neither box, since neither checked entry is a list of texts
- **AND** a wrong entry whose accepted list is empty is marked wrong with no right-answer text on the lesson page

#### Scenario: web-item-reorder/R6-S6 A reload restores the lines, the banks and the result
- **GIVEN** a lesson with a reorder item of the content of R5-S1 whose `GET .../answers` entry holds `answer` `[["I", "like", "green", "apples"], ["She", "reads", "books"]]` and a result with its marks, a second reorder item with no entry, and `[]` in a second run (a component test, and Playwright against the real backend after a send and a reload)
- **WHEN** the page is shown
- **THEN** each line of the first item holds the stored order, its bank is empty, "Start again" is enabled, the result block is shown, each box is marked as the entry's `marks` say with the right answer under a wrong one, no message is shown, and the status regions say nothing
- **AND** the second item, and every item in the second run, has empty lines, full banks in the received order, no mark and no result
- **AND** with the stored answers failing to load the units and "Check" are held (web-student-content R4-S14), with no mark

#### Scenario: web-item-reorder/R6-S7 A changed item shows the note, keeps the units that still exist and shows no rows
- **GIVEN** a reorder item answered `[["I", "like", "green", "apples"], ["She", "reads", "books"]]` with `itemChanged` true, after the teacher reworded "apples" to "pears" (a component test; Playwright with the real backend, the teacher editing through the API), in a second run the teacher removed the second entry, in a third run added a third one
- **WHEN** the page is shown, and in the first run the student then presses "Send"
- **THEN** the neutral note "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.») with `role="status"` stands above the item result line, and there are no rows, no mark and no right answer (web-student-content R5-S5)
- **AND** the line of exercise 1 holds "I", "like", "green" in the stored order and its bank "pears", with no message; exercise 2 holds its stored order; the second run shows one exercise with its stored order, the third shows the new exercise with an empty line
- **AND** the Send of the first run sends no request: exercise 1 is incomplete, its box is marked and focused (R5-S3)

#### Scenario: web-item-reorder/R6-S8 The teacher's results page shows the same rows
- **GIVEN** a teacher's results page (web-course-students R6) with a reorder item in its snapshot, content language `en`, in a second run unreadable (`lang` `''`), one answer with a `null` entry and `itemChanged` true, UI language `en` (a component test)
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, its result line and, through `AnswerResultItem` with no page change, one row per entry with "Exercise n", "Your answer" (none for the `null` entry) and, for a wrong one, "Right answer", the content being the client's projection of the snapshot
- **AND** with `lang` `''` no span of the rows carries a `lang` attribute, else the units carry `en`, and no hint and no list of units to choose from stand in the rows

#### Scenario: web-item-reorder/R6-S9 The rows fit a phone screen in English and Russian
- **GIVEN** a reorder item in the mode `words` of several entries all wrong, among them a unit of 100 letters with no space, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every box is marked wrong, its units wrap inside the line and its icon stays inside the box beside the line, never on a line of its own; a long unit wraps anywhere
- **AND** the lines "Right answer: ..." wrap anywhere, none is clipped, the item result wraps whole, and the page has no horizontal scroll
- **AND** on the teacher's results page for that answer at 360 and 320 CSS px the labels and the lines "Your answer: ..." and "Right answer: ..." wrap anywhere, none is clipped, and the page has no horizontal scroll

#### Scenario: web-item-reorder/R6-S10 An exercise with an error shows no mark
- **GIVEN** the item of R6-S2 (first run) with both boxes marked, in a second run with a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `answer[0]` `INVALID_FORMAT`
- **WHEN** in the first run the student takes a unit of exercise 1 back and presses "Check"; in the second presses "Check", then takes the last unit of exercise 1 back and places it again
- **THEN** in the first run the box of exercise 1 shows "Place all the parts." with the error look and focus, and no mark, mark icon or right answer, while exercise 2 keeps its mark
- **AND** in the second run after the 400 the box of exercise 1 shows its message and no mark and exercise 2 keeps its mark; taking the unit back removes the message and leaves no mark; placing it again, so the order is the checked one, brings the mark and right answer back

#### Scenario: web-item-reorder/R6-S11 What a screen reader gets from a marked exercise
- **GIVEN** the item of R6-S2 (first run), in `en` and in `ru`, in a course whose content language is the other of the two
- **WHEN** the answer boxes and unit buttons are read by their accessible name and description, and the student presses "Check" and the re-read returns the same result
- **THEN** each box is a `group` named as without marks, the description of the first "Not correct" («Неверно») followed by the right answer and of the second "Correct" («Верно»); the unit buttons' names are their texts
- **AND** the hidden word and the "Right answer" words carry the UI language as `lang` and the units of the right answer the content `lang`, the icons are `aria-hidden`, no box has `aria-invalid`, and the marks add no live region, `role="alert"` or tab stop
- **AND** the result word is written once to the frame's live region, the View's status says nothing about the result, and focus after "Check" is never on `<body>`

#### Scenario: web-item-reorder/R6-S12 A send in flight and a locked item keep the marks
- **GIVEN** the item of R6-S2 (first run) with its marks, in separate runs: the `PUT` held; the `PUT` answering 500; the entry with `locked` true (a sent homework); the live lesson whose session has ended
- **WHEN** "Check" is pressed in the first two runs, and the page is shown in the others
- **THEN** every unit and "Start again" is disabled and the unchanged boxes keep their marks, also after the 500 beside its banner
- **AND** the units are dimmed, while the box's border and icon and the right-answer lines are not

#### Scenario: web-item-reorder/R6-S13 Held-back marks, a partial result and a removed or restarted answer mark nothing
- **GIVEN** an answered reorder item, in separate runs: `marks` and `acceptedAnswers` null (attempts left); a `PUT` answering 200 whose re-read fails, then succeeds on "Try again"; a later read of the answers that no longer has the entry; a confirmed "Answer again"
- **WHEN** each state is shown
- **THEN** no box is marked and no right answer is shown: the held-back result is the result line alone, the partial result is that of web-student-content R4-S9, and after the removal and the restart there is no result
- **AND** after "Try again" succeeds the marks and right answers of the new read are shown

#### Scenario: web-item-reorder/R6-S14 The marked box keeps its units still and their focus ring visible
- **GIVEN** (Playwright) a reorder item of one short exercise answered wrong, at 1280 CSS px
- **WHEN** the result is shown, and the pointer and then the keyboard focus go to a unit in the marked line
- **THEN** the box has the border colour and fill of its mark, also while the pointer is over one of its units
- **AND** the first unit of the line stands where it stood before the check, the box keeps its height, and the focus ring of the unit is shown whole

#### Scenario: web-item-reorder/R6-S15 The previews and the teacher's results page mark no exercise
- **GIVEN** a reorder item with a stored answer, shown in the lesson preview, the editor preview and the teacher's results page (component tests)
- **WHEN** each is shown
- **THEN** no box or button has a mark, mark icon, hidden word or right answer
- **AND** the preview shows no result, and the results page shows the rows of R6-S8
