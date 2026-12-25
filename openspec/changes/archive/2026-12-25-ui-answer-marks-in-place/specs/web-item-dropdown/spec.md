# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a dropdown item

After a send and after a reload a dropdown item SHALL show its stored answer in the selects and its result under "Check": the item result once and no rows. Each gap is marked in place (web-student-content R5), a wrong one followed by "Right answer: <text>". Nothing is marked when `answer`, `marks` or `acceptedAnswers` do not line up with the gap count, or for a changed item. The teacher's results page keeps a row per gap: mark, "Gap n", option sent and right answer.

#### Scenario: web-item-dropdown/R6-S1 A correct result has a row for every gap
- **GIVEN** a dropdown item of two gaps, "is", "was", "are" and "dog", "cat", answered `[1, 0]` with `marks` `["correct", "correct"]` and `acceptedAnswers` `[["was"], ["dog"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per gap": each select is marked correct as web-student-content R5-S2 says (success border and fill, the `right` icon after it), its description the hidden word "Correct", its name "Gap n" as before, and no "Right answer" text; the item result word is the only visible word of the result and no mark is a tab stop
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per gap" (Russian «Результат по пропускам») with two rows: the `right` icon at `--icon-size-small` (`aria-hidden`), the hidden word "Correct", the label "Gap 1" or "Gap 2" in weight 600 and the option sent, "was" and "dog", looked up by its index in the current content and shown in a span with the content `lang`, with no "Right answer" line and no tab stop

#### Scenario: web-item-dropdown/R6-S2 A wrong result marks each gap and gives the right answer under a wrong gap
- **GIVEN** a dropdown item of three gaps with the options "is", "was", "are"; "dog", "cat"; "was", "were", answered `[0, null, 1]` with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["is"], ["dog"], ["was"]]`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page, under "Not correct" («Неверно») and with no list, the first select is marked correct; the second, showing "Choose", is marked wrong and followed by "Right answer: dog" (Russian «Правильный ответ: dog»); the third, showing "were", is marked wrong and followed by "Right answer: was"
- **AND** in the `AnswerResult` of the teacher's results page the first row has the `right` icon and "is", the second the `wrong` icon, the hidden word "Not correct", the label "Gap 2" alone and the muted line "Right answer: dog", the third the `wrong` icon, "Gap 3", "were" and "Right answer: was"
- **AND** the right answer, in both places, is in a span with the content `lang` as plain text, never clipped or ended with an ellipsis; a correct gap shows none; the strings are the keys `items.dropdown.result.perGap` and `items.dropdown.result.rightAnswer`, not the keys of gap fill

#### Scenario: web-item-dropdown/R6-S3 After a result the selects stay editable, the rows belong to the stored answer and a new send replaces them
- **GIVEN** the item of R6-S2 shown with its result
- **WHEN** the student picks "cat" in "Gap 2" without sending, picks "Choose" again, picks "cat", and then presses "Check"
- **THEN** after a pick of "cat" "Gap 2" has no mark and no right answer and the other two keep theirs; after "Choose" its mark and right answer are back; the item result does not change, the live region is not written, the selects hold what is picked, and "Check" has the same label and is enabled
- **AND** the `PUT` carries the new choices (`[0, 1, 1]`), the old result block stays under the `View` with `aria-busy="true"` while it is held, "Gap 1" and "Gap 3" keep their marks, and when the re-read returns, the item result and all marks and right answers come from it and the result word is announced again, also when it is the same

#### Scenario: web-item-dropdown/R6-S4 Rows that do not line up are not drawn, and a missing option shows the label alone
- **GIVEN** `dropdown` over content with two gaps (component and unit tests, one case per row): `marks` null; `marks` of one element; `acceptedAnswers` of three arrays; checked `answer` of one element; `marks` not an array; `marks` `["correct", 5]`; `acceptedAnswers` `[["a"], "b"]`; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no gap, and neither throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with data that lines up the rows and the marks are drawn, and an `answer` element that is out of range, not an integer or not a number shows the label alone in its row, with the right answer under it when wrong; on the lesson page its select shows "Choose" and has no mark

#### Scenario: web-item-dropdown/R6-S5 A reload shows the stored choices and the result
- **GIVEN** a lesson with a dropdown item of two gaps whose `GET .../answers` entry holds `answer` `[2, null]` with the result `wrong`, `marks` and `acceptedAnswers`, and a second dropdown item with no entry, and `[]` in a second run (a component test, and Playwright against the real backend after a send and a reload)
- **WHEN** the page is shown
- **THEN** the first item's "Gap 1" shows "are" and "Gap 2" shows "Choose", each marked as the entry's `marks` say with the right answer after a wrong one; the second item shows "Choose" everywhere, no mark and no result, with no "unsaved" marker
- **AND** the second run gives "Choose" in every select of every item, no mark and no result, and with the stored answers failing to load the selects and "Check" are held as web-student-content R4-S14 says

#### Scenario: web-item-dropdown/R6-S6 A changed item shows the note and the choices that no longer exist as unchosen
- **GIVEN** a dropdown item answered `[2, 1]` with `itemChanged` true, `marks` and `acceptedAnswers` of two gaps, while the teacher has since removed the third option of the first gap (a component test; with the real backend the teacher edits the item through the API), and in a second run the item now has three gaps, in a third run one gap
- **WHEN** the page is shown
- **THEN** the neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands above the result block, and "Gap 1" shows "Choose" (the stored index has no option) while "Gap 2" shows its option, and the item result line is shown with no rows and no marks, although the units line up
- **AND** the second run shows "Gap 3" as "Choose", no rows and no marks, and the third run shows the one gap fitted, with no rows and no marks
- **AND** an index that still exists keeps pointing at the option now at that place, the one text the `View` can show, and the note is the only warning

#### Scenario: web-item-dropdown/R6-S7 The rows fit a phone screen in English and Russian
- **GIVEN** a dropdown item of 25 gaps all wrong, the sent option of one gap 100 letters long, accepted answers of 100 letters each, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every select is marked wrong with its icon inside the column, the lines "Right answer: …" («Правильный ответ: …») wrap and are not clipped, the item result «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** the selects and the messages keep the spacing of R5-S8, and no mark or right answer is a tab stop
- **AND** on the teacher's results page for that answer at 360 CSS px the rows' labels, sent options and right-answer lines wrap and are not clipped, no row is a tab stop, and the page has no horizontal scroll

#### Scenario: web-item-dropdown/R6-S8 The teacher's results page shows the same rows, with no content language
- **GIVEN** a teacher's results page (web-course-students R6) over an answers payload with a dropdown item with the options "is", "was"; "dog", "cat", answered `[1, 0]` with `marks` `["wrong", "correct"]` and `acceptedAnswers` `[["is"], ["dog"]]`, the item's payload snapshot holding `correct`, a course whose content language cannot be read (`lang` is `''`) and in a second run a content language `en`, UI language `en`
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, the result line "Not correct" and a row per gap through `AnswerResultItem` (the wrong one with "Right answer: is"), the options ("was" and "dog") looked up in the projected content, with no `correct` in the DOM
- **AND** with `lang` `''` no span carries a `lang` attribute and the rows use the UI language for formatting, and in the second run the spans carry `en`

#### Scenario: web-item-dropdown/R6-S9 A gap with an error shows no mark
- **GIVEN** a dropdown item of two gaps answered `[0, null]` with `marks` `["correct", "wrong"]` (stored by an API client), and in a second run a stored answer `[0, 1]` with `marks` `["correct", "wrong"]` and a `PUT` answering 400 with `errors` `answer[0]` `INVALID_FORMAT`
- **WHEN** in the first run the student presses "Check", picks an option in "Gap 2" and picks "Choose" again; in the second presses "Check", picks another option in "Gap 1" and picks the checked one again
- **THEN** in the first run the refused send shows "Gap 2" its message and no mark or right answer while "Gap 1" keeps its mark, and once the pick has removed the message, "Choose" brings the mark and right answer back
- **AND** in the second run "Gap 1" shows its message and no mark; the other pick removes the message and leaves no mark; the checked option brings the mark back
