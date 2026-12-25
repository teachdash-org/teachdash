# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a word-box item

After a send and after a reload a word-box item SHALL show its stored words in the gaps they fit and its result under "Check": the item result once and no rows. Each gap is marked in place (web-student-content R5), a wrong one followed by "Right answer: <text>". Nothing is marked when `answer`, `marks` or `acceptedAnswers` do not line up with the gap count, or for a changed item. The teacher's results page keeps a row per gap: mark, "Gap n", stored word and right answer.

#### Scenario: web-item-word-box/R6-S1 A correct result has a row for every gap
- **GIVEN** a word-box item of two gaps answered `["go", "ran"]` with `marks` `["correct", "correct"]` and `acceptedAnswers` `[["go"], ["ran"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per gap": each gap button is marked correct as web-student-content R5-S2 says (success border and fill, the `right` icon after it), with the hidden word "Correct" in its description, its accessible name unchanged and no "Right answer" text; the item result word is the only visible word of the result and no mark is a tab stop
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per gap" (Russian «Результат по пропускам») with one row for each gap: the `right` icon (`aria-hidden`), the hidden word "Correct", the label "Gap 1" or "Gap 2" and the stored word on one line in a span with the content `lang`, with no "Right answer" line and no tab stop

#### Scenario: web-item-word-box/R6-S2 A wrong or partial result marks each gap and gives the right answer under a wrong gap
- **GIVEN** a word-box item of four gaps with the box `["go", "go", "go", "ran", "**swim**"]` answered `["go", "go", null, "  "]` with the result `wrong`, `marks` `["correct", "wrong", "wrong", "wrong"]` and `acceptedAnswers` `[["go"], ["ran"], ["go"], ["**swim**"]]`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page, under "Not correct" («Неверно») and with no list, gap 1 is marked correct; gap 2 is marked wrong with "Right answer: ran" (Russian «Правильный ответ: ran») directly after it; the empty gap 3 is marked wrong with "Right answer: go"; gap 4, whose stored blank no box word can show, is empty and unmarked, and the previous-answer line of web-student-content R5-S6 is shown
- **AND** in the `AnswerResult` of the teacher's results page row 1 has the `right` icon and "go", row 2 the `wrong` icon, the hidden word, "Gap 2", "go" and "Right answer: ran", and rows 3 and 4 the label alone (a `null` or blank word) with "Right answer: go" and the right answer `**swim**` as those characters, with no `strong` or `b` element
- **AND** the stored word of a row and the right answer, in both places, are plain text (no Markdown, formula or link) in a span with the content `lang`, never clipped; the strings are the keys `items.wordBox.result.perGap` and `items.wordBox.result.rightAnswer`

#### Scenario: web-item-word-box/R6-S3 After a result the View stays editable and a new send replaces the rows
- **GIVEN** the item of R6-S2 shown with its result
- **WHEN** the student, without sending, empties gap 2 and puts "ran" in it, puts "go" in gap 3 and `**swim**` in gap 4, and then presses "Check"
- **THEN** before the send gaps 2 and 3 lose their marks and right answers as each changes, gap 1 keeps its mark, the item result does not change and the live region of the result is not written; "Check" has the same label and is enabled
- **AND** the `PUT` carries `["go", "ran", "go", "**swim**"]`, the old result block stays with `aria-busy="true"` while it is held, gap 1 keeps its mark, and when the re-read returns, the marks and right answers of all gaps come from it and the result word is announced again, also when it is the same

#### Scenario: web-item-word-box/R6-S4 Rows that do not line up are not drawn
- **GIVEN** `gap-fill-word-box` over content with two gaps (component and unit tests, one case per row): `marks` null; `marks` of one element; `marks` `["correct", 5]`; `acceptedAnswers` of three arrays; `acceptedAnswers` `[["a"], "b"]`; checked `answer` of one element; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no gap, and neither throws, so the page shows the item result line alone
- **AND** with lists that line up the rows and the marks are drawn, and an `answer` element that is not a string shows the label alone in its row

#### Scenario: web-item-word-box/R6-S5 A reload shows the stored words and the result
- **GIVEN** a lesson with a word-box item of three gaps and the box `["go", "went", "go"]` whose `GET .../answers` entry holds `answer` `["go", null, "go"]` with the result `wrong`, `marks` and `acceptedAnswers`, a second word-box item with no entry, and `[]` in a second run (a component test, and Playwright against the real backend, where the entry is seeded by a `PUT` through the API, since "Check" is blocked while a gap is empty)
- **WHEN** the page is shown
- **THEN** gaps 1 and 3 of the first item hold "go" with both "go" words used in gap order, gap 2 is empty, all three gaps are marked as the entry's `marks` say, the empty one too, each wrong one with its right answer, and the second item has every gap empty, no mark and no result
- **AND** the second run gives empty gaps, no mark and no result in every item, and with the stored answers failing to load the View and "Check" are held as web-student-content R4-S14 says

#### Scenario: web-item-word-box/R6-S6 A changed item shows the note and no rows
- **GIVEN** a word-box item answered `["go", "ran"]` with `itemChanged` true, `marks` and `acceptedAnswers` of two gaps, while the teacher has since replaced the answer "ran" with "run", so the box is "go", "run" (a component test; with the real backend the teacher edits the item through the API), and in a second run the item now has three gaps and the box "go", "run", "x"
- **WHEN** the page is shown, and in the first run the student fills the empty gap and sends
- **THEN** the neutral note "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.») stands above the item result line, with no rows and no marks, gap 1 holds "go" and gap 2 is empty
- **AND** the second run holds "go" in gap 1 and gaps 2 and 3 empty ("ran" is not in the box), with the note, no rows and no marks
- **AND** after the new send of the current item the gaps are marked

#### Scenario: web-item-word-box/R6-S7 The rows fit a phone screen in English and Russian
- **GIVEN** a word-box item of 25 gaps all wrong with 100-letter words sent and accepted, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every gap is marked wrong, the words in the gaps, the icons and the lines "Right answer: …" («Правильный ответ: …») wrap and are not clipped, the item result wraps whole, and the page has no horizontal scroll
- **AND** on the teacher's results page for that answer at 360 CSS px the rows' labels, sent words and right-answer lines wrap and are not clipped, no row is a tab stop, and the page has no horizontal scroll

#### Scenario: web-item-word-box/R6-S8 The teacher's results page shows the same rows
- **GIVEN** a teacher's results page (web-course-students R6) over a word-box item answered `["ran", "go"]` with `marks` `["wrong", "wrong"]` and `acceptedAnswers` `[["go"], ["ran"]]`, a course whose content language cannot be read (`lang` is `''`) and in a second run `en`, UI language `en`
- **WHEN** the page is shown
- **THEN** the item shows the result line "Not correct" and two rows with "ran" and "go" and their "Right answer" lines, with no `View` and no mark in place
- **AND** with `lang` `''` no span carries a `lang` attribute, and in the second run the spans carry `en`

#### Scenario: web-item-word-box/R6-S9 A gap keeps its mark only while it holds the checked word
- **GIVEN** the box `["go", "go", "ran"]`, two gaps answered `["go", "ran"]` with `marks` `["correct", "wrong"]` and `acceptedAnswers` `[["go"], ["go"]]`, and in a second run a `PUT` answering 400 with `errors` `answer[0]` `INVALID_FORMAT`
- **WHEN** in the first run the student empties gap 1 and puts the other "go" of the box into it, then empties gap 2 and puts the remaining "go" into it, then empties gap 2 and puts "ran" back; in the second the student presses "Check"
- **THEN** an emptied gap has no mark and no right answer and the other gap keeps its own; gap 1 is marked again although its word comes from another place in the box; gap 2 holding "go" is unmarked, and holding "ran" again is marked wrong with "Right answer: go"
- **AND** in the second run gap 1 shows its message and no mark, while gap 2 keeps its mark
- **AND** focus after each press is where web-item-word-box R3 puts it without marks
