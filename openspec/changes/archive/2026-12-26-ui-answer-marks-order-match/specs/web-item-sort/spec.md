# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a sort item

After a send and after a reload the sort item SHALL show its stored words in their columns, found by text, and its result under "Check": the item result once and no rows. Each placed word is marked in place (web-student-content R5), by its text and while in its checked column, a wrong one followed by "Right answer: <title>". An unplaced word has no mark. Nothing is marked when the lists do not line up or for a changed item. The teacher's results page keeps a row per placed word.

#### Scenario: web-item-sort/R6-S1 A correct result has a row for every placed word
- **GIVEN** a sort item of R3-S1's first content answered `[["cat", "dog"], ["apple", "pear"]]` with `marks` of four `correct` and `acceptedAnswers` `[["Animals"], ["Animals"], ["Fruit"], ["Fruit"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per word" («Результат по словам»): each placed word's button is marked correct (a `--border-width-strong` `--color-success-text` border, the `--color-success-background` fill and, inside the button after the text, the `right` icon at `--icon-size-small`, `aria-hidden`), its description the hidden word "Correct", with no "Right answer"; no column is marked and the counts are unchanged
- **AND** the item result word is the only visible word of the result, and no mark is a tab stop: after the View's controls the only stop is the frame's "Answer again"
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per word" («Результат по словам») with one row per placed word, column by column in the answer's order: the `right` icon (`aria-hidden`), the visually hidden word "Correct", the word "cat" and "Your column: Animals" («Ваш столбец: Animals») on one line, the word and the title each in a span with the content language as `lang`
- **AND** in a browser test at 1280 CSS px on that page the icon, the word "cat" and "Your column: Animals" of its row stand on one line, a correct row has no "Right answer" line, and no row is a tab stop

#### Scenario: web-item-sort/R6-S2 A wrong word is marked and the right column is named
- **GIVEN** the same item answered `[["cat", "apple"], ["dog", "pear"]]` with the result `wrong`, `marks` `["correct", "wrong", "wrong", "correct"]` and `acceptedAnswers` `[["Animals"], ["Fruit"], ["Animals"], ["Fruit"]]`, and in a second run a content whose first title is blank, whose second title is `<b>y</b> $$z$$` and which has the word `<b>x</b>` in place of "cat", answered `[["<b>x</b>", "apple"], ["dog", "pear"]]` with `marks` `["correct", "wrong", "correct", "correct"]` and the right column of "apple" the second
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page in the first run, under "Not correct" («Неверно») and with no list, "apple" and "dog" are marked wrong (the danger tokens and the `wrong` icon) and followed under their buttons, inside their columns, by the muted "Right answer: Fruit" and "Right answer: Animals" («Правильный ответ: …»); "cat" and "pear" are marked correct with no such line, and the right title stands in a span with the content `lang`
- **AND** in the second run the word `<b>x</b>` on its button and the title `<b>y</b> $$z$$` in the right answer of "apple" stand as those characters with no `b` element and no formula
- **AND** in the `AnswerResult` of the teacher's results page the rows of "apple" and "dog" have the `wrong` icon, the hidden word and the lines "Right answer: Fruit" and "Right answer: Animals", and the rows of "cat" and "pear" the `right` icon and no such line; in the second run the blank title reads "Column 1" («Столбец 1») in "Your column: …", and the word `<b>x</b>` and the title `<b>y</b> $$z$$`, in "Your column: …" of "dog" and "pear" and in "Right answer: …" of "apple", stand as those characters with no `b` element and no formula
- **AND** words and titles are plain text, never clamped (in a browser: R6-S8), and the strings are the keys `items.sort.result.perWord`, `items.sort.result.yourColumn` and `items.sort.result.rightAnswer`

#### Scenario: web-item-sort/R6-S3 A partly placed stored answer has rows for the placed words only
- **GIVEN** the item of R6-S1 whose stored answer is `[null, ["apple"]]` with the result `wrong`, `marks` `["correct"]` and `acceptedAnswers` `[["Fruit"]]` (the backend accepts it, though "Check" does not send it), and in a second run `[[], []]` with `marks` `[]` and `acceptedAnswers` `[]` (a component test)
- **WHEN** the page is shown
- **THEN** the first run shows "apple" in "Fruit" marked correct, the other words in the bank, "Not correct" and no list; no unplaced word is marked
- **AND** the second run shows every word in the bank, no mark and "Not correct"
- **AND** the `AnswerResult` of the first run has one row, for "apple", and that of the second run draws no list

#### Scenario: web-item-sort/R6-S4 After a result the View stays editable and a new send replaces the rows
- **GIVEN** the item of R6-S2 (its first run) shown with its result (a component test)
- **WHEN** the student takes "cat" back, takes "apple" back and puts it in "Fruit", takes it back and puts it in "Animals", puts "cat" back in "Animals", and then takes "apple" and "dog" back, places each in its other column and presses "Check"
- **THEN** a word in the bank or in another column than the checked one has no mark and no right answer, and every other word keeps its own: after "cat" is taken back, "apple", now first in "Animals", keeps the wrong mark and "Right answer: Fruit", and "dog" and "pear" keep theirs
- **AND** a word back in its checked column has its mark again, wherever it stands in the column, so after "cat" returns behind "apple" all four marks are shown while "Result of your previous answer" stays, the order in the column differing
- **AND** before the send the item result does not change, the live region of the result is not written, and "Check" has the same label and is enabled
- **AND** the `PUT` carries `[["cat", "dog"], ["pear", "apple"]]`, the old result block stays with `aria-busy="true"` while it is held, "cat" and "pear" keep their marks, and when the re-read returns, the result and all marks come from it and the result word is announced again

#### Scenario: web-item-sort/R6-S5 Rows that do not line up are not drawn
- **GIVEN** `sort` over the content of R3-S1 and the checked answer `[["cat"], ["apple"]]`, `marks` of two `correct` and `acceptedAnswers` of two lists, each case changing only what it names (component and unit tests, one case per row): `marks` null; `marks` of one element; `marks` `["correct", 5]`; `acceptedAnswers` of three lists; `acceptedAnswers` `[["Animals"], "Fruit"]`; `answer` null; `answer` `"cat"` with `marks` and `acceptedAnswers` of three; `answer` `[["cat"], 5]` with two of each; `answer` `[["cat", 5], ["apple"]]` with three of each; `answer` `[["cat"], ["apple"], ["pear"]]`, three columns over two titles, with three of each; `answer`, `marks` and `acceptedAnswers` all null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** neither throws, the `AnswerResult` renders nothing and the `View` marks no word, so the page shows the item result line alone
- **AND** with lists that line up the rows and the marks are drawn, a `null` column counting no word
- **AND** with checked `answer` `[["cat", "cat"], ["apple"]]` and three marks (data the backend refuses) the `View` marks "apple" and never "cat", and a wrong word whose right title is missing or blank has the mark and no right-answer text

#### Scenario: web-item-sort/R6-S6 A reload shows the stored words in their columns and the result
- **GIVEN** a lesson with a sort item of R3-S1's content whose `GET .../answers` entry holds `answer` `[["dog"], ["cat", "apple"]]` with the result `wrong`, a second sort item with no entry, and `[]` in a second run (a component test); and in a browser test against the real backend the same lesson where the student has placed "dog" in "Animals" and "cat", "apple", "pear" in "Fruit" and pressed "Check"
- **WHEN** the page is shown
- **THEN** the first item shows "dog" in "Animals" and "cat" then "apple" in "Fruit", found by their text, "pear" in the bank, "Start again" enabled and its result block, each placed word marked as the entry's `marks` say in the answer's order and "pear" unmarked; nothing is announced and focus does not move
- **AND** the second item and the second run show every word in the bank, no mark and no result, and with the stored answers failing to load the View and "Check" are held as web-student-content R4-S14 says, with no mark
- **AND** in the browser test, after a reload, the first item shows "dog" in "Animals", "cat", "apple", "pear" in "Fruit" in that order, "All words are placed.", "Start again" enabled, its result block and four marked words, and the second item no result

#### Scenario: web-item-sort/R6-S7 A changed item shows the note, the words that still exist and no rows
- **GIVEN** a sort item answered `[["cat", "apple"], ["dog"]]` with `itemChanged` true, while the teacher has since removed "apple" and added "fig" (a component test), and in a second run an item answered over three columns `[["cat"], ["dog"], ["pear"]]` that now has two; and in a browser test against the real backend an item of R3-S1's content answered by "Send" as `[["cat", "apple"], ["dog", "pear"]]`, after which the teacher removes "apple" and adds "fig" through the API
- **WHEN** the page is shown, and in the first run the student places the loose words and sends
- **THEN** the neutral note "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.») stands above the item result line, with no rows, no mark and no right answer; "cat" is in "Animals", "dog" in "Fruit", "apple" is shown nowhere and "fig" is in the bank with the other loose words
- **AND** the second run keeps "cat" and "dog" in the first two columns (matched by index) and has "pear" in the bank
- **AND** after the new send of the current item the marks of the new result are shown
- **AND** the browser test shows the note, no rows and no mark, "cat" in "Animals", "dog" and "pear" in "Fruit", "fig" in the bank and "apple" nowhere

#### Scenario: web-item-sort/R6-S8 The rows fit a phone screen in English and Russian
- **GIVEN** a sort item of 10 columns and 50 words with a 100-letter word and a 100-letter title, every word sent in a wrong column, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every word is marked wrong with its icon inside its button, the words and the lines "Right answer: …" wrap and are not clipped, a line stays inside its column and no column grows wider, the item result wraps whole, and the page has no horizontal scroll
- **AND** on the teacher's results page for that answer at 360 and 320 CSS px the words and the lines "Your column: …" and "Right answer: …" wrap and are not clipped, and the page has no horizontal scroll

#### Scenario: web-item-sort/R6-S9 The teacher's results page shows the same rows
- **GIVEN** a teacher's results page (web-course-students R6) over a sort item answered `[["apple"], ["cat"]]` with `marks` `["wrong", "wrong"]` and `acceptedAnswers` `[["Fruit"], ["Animals"]]`, a course whose content language cannot be read (`lang` is `''`) and in a second run `en`, UI language `en` (a component test)
- **WHEN** the page is shown
- **THEN** the item shows the result line "Not correct" and two rows, "apple" and "cat", with their "Your column: …" and "Right answer: …" lines, and no `View`
- **AND** with `lang` `''` no span carries a `lang` attribute, and in the second run the spans carry `en`

#### Scenario: web-item-sort/R6-S10 A column with an error hides the marks of its words
- **GIVEN** the item of R6-S2 (first run) with its marks, a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `answer[1]` `INVALID_FORMAT`
- **WHEN** the student presses "Check", then takes "pear" back from "Fruit"
- **THEN** after the 400 "Fruit" shows its message and "dog" and "pear" have no mark, mark icon or right answer, while "cat" and "apple" keep theirs
- **AND** taking "pear" back removes the message, "dog", still in its checked column, has its mark and right answer again, and "pear" in the bank has none

#### Scenario: web-item-sort/R6-S11 What a screen reader gets from a marked word
- **GIVEN** the item of R6-S2 (first run), in `en` and in `ru`, in a course whose content language is the other of the two
- **WHEN** the placed words are read by their accessible name and description, and the student presses "Check" and the re-read returns the same result
- **THEN** each name is the word alone; the description of "cat" is "Correct" («Верно») and of "apple" "Not correct" («Неверно») followed by "Right answer: Fruit"
- **AND** the hidden word and the "Right answer" words carry the UI language as `lang` and the title the content `lang`, the icons are `aria-hidden`, no word has `aria-invalid`, and the marks add no live region, `role="alert"` or tab stop
- **AND** the result word is written once to the frame's live region, the View's status says nothing about the result, and focus after "Check" is never on `<body>`

#### Scenario: web-item-sort/R6-S12 A send in flight and a locked item keep the marks
- **GIVEN** the item of R6-S2 (first run) with its marks, in separate runs: the `PUT` held; the `PUT` answering 500; the entry with `locked` true (a sent homework); the live lesson whose session has ended
- **WHEN** "Check" is pressed in the first two runs, and the page is shown in the others
- **THEN** every button is disabled and the unmoved words keep their marks, also after the 500 beside its banner
- **AND** a marked word is dimmed whole, its icon included (`--opacity-disabled`), and the right-answer lines are not dimmed

#### Scenario: web-item-sort/R6-S13 Held-back marks, a partial result and a removed or restarted answer mark nothing
- **GIVEN** an answered sort item, in separate runs: `marks` and `acceptedAnswers` null (attempts left); a `PUT` answering 200 whose re-read fails, then succeeds on "Try again"; a later read of the answers that no longer has the entry; a confirmed "Answer again"
- **WHEN** each state is shown
- **THEN** no word is marked and no right answer is shown: the held-back result is the result line alone, the partial result is that of web-student-content R4-S9, and after the removal and the restart there is no result
- **AND** after "Try again" succeeds the marks and right answers of the new read are shown

#### Scenario: web-item-sort/R6-S14 The marked word holds under a hover and a focus
- **GIVEN** (Playwright) a sort item answered wrong, at 1280 CSS px, with a correct and a wrong word on one line of a column and the wrong word's "Right answer: …" line wider than its button
- **WHEN** the result is shown, and the pointer and then the keyboard focus go to a marked word
- **THEN** each placed word has the border colour and fill of its mark, and under a hover keeps its status border; the bank words look as before
- **AND** the first word of a column stands where it stood before the check, and the focus ring of the focused word is shown whole
- **AND** the correct word beside the wrong one keeps the height it had before the check, and the wrong word's button is sized by its own content, narrower than its "Right answer: …" line

#### Scenario: web-item-sort/R6-S15 The previews and the teacher's results page mark no word
- **GIVEN** a sort item with a stored answer, shown in the lesson preview, the editor preview and the teacher's results page (component tests)
- **WHEN** each is shown
- **THEN** no button has a mark, mark icon, hidden word or right answer
- **AND** the preview shows no result, and the results page shows the rows of R6-S9
