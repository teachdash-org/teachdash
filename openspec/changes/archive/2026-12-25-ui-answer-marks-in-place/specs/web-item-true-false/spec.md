# Spec Delta

## MODIFIED Requirements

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
