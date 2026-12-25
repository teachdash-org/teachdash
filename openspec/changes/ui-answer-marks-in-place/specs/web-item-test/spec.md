# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a test item

A test item SHALL give the student no result rows. After a result each question is marked in place (web-student-content R5): single choice on the picked option, or at the legend with no pick; several answers at the legend only, options unmarked; a wrong question with "Right answer: ..." under its options. After a reload the stored picks are checked; a changed item has the frame's note and no marks. The teacher's results page draws one stacked `ui/ResultRows` row per question.

#### Scenario: web-item-test/R6-S1 A correct result has a row for every question
- **GIVEN** a lesson page with a test item (question 1 radio "Which word is a verb?" with "run" right; question 2 checkbox "Pick the colours" with "red" and "blue" right), an answer sent with "run", "red" and "blue", UI language `en`, and in a second run `ru` with a Russian item (a component test over a stubbed lesson, and a browser test over the real backend)
- **WHEN** the result is read back
- **THEN** the item line is "Correct" (icon and word) with no list "Result per question"; in question 1 the row of "run" is marked correct (success border and fill instead of the accent look, the `right` icon at its end) and the other options are not; in question 2 the `right` icon stands after the legend and every option keeps its look; there is no "Right answer" text
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per question" («Результат по вопросам») of two `layout="stacked"` rows: a `right` icon with the hidden word "Correct", the question text in weight 600, and "Your answer: red and blue" («Ваш ответ: красный и синий»), question 1 "Your answer: run", no "Right answer" line; the lists are joined with the conjunction of `Intl.ListFormat` in the content language (the UI language when the content language is malformed), the texts go through `PlainText` with the content `lang`, and `src/items/test/` holds no CSS rule for rows: they are the CSS of `ui/ResultRows`

#### Scenario: web-item-test/R6-S2 A wrong result marks each question and gives the right options under a wrong one
- **GIVEN** the item of R6-S1 with an answer of "table" in question 1 and "red" in question 2, and a third question with an answer of an empty list, a real backend, UI language `en` and in a second run `ru`
- **WHEN** the result is read back
- **THEN** the item line is "Not correct" with no list; in question 1 the row of "table" is marked wrong (danger border and fill, the `wrong` icon), "run" is not marked, and "Right answer: run" stands under the options; in question 2 the `wrong` icon stands after the legend, neither "red" nor "blue" has status colours, and "Right answer: red and blue" stands under the options; the right options are the texts of `acceptedAnswers[i]` in the stored order, joined as in R6-S1
- **AND** a correct question has no "Right answer" line, the line wraps anywhere and is never clamped, and every text is shown literally
- **AND** the `AnswerResult` of the teacher's results page shows the same facts as rows: question 1 `wrong` with "Your answer: table" and the muted "Right answer: run", question 2 `wrong` with "Your answer: red" and "Right answer: red and blue", the rows `--space-group` apart and the lines of a row at most `--space-adjacent` apart

#### Scenario: web-item-test/R6-S3 An unanswered question reads "No answer" and a question with no correct option has its own wording
- **GIVEN** a test item whose single-choice question 3 has no correct option, answers of `[[0], [0, 2], []]` (right: the third question is right with nothing chosen), and of `[[0], [0, 2], [1]]` (wrong), a wrong answer with question 2 unanswered, and a wrong answer `[[0], [7, 9], []]` whose indexes of question 2 no longer exist in the content, UI language `en`, in a second run `ru` (component tests over the entry, a browser test over the real backend)
- **WHEN** the results are read back
- **THEN** on the lesson page question 3 of the first answer has the `right` icon at its legend, no marked option and no right-answer line; of the second its picked option is marked wrong with "Right answer: no option" («Правильный ответ: ни один вариант»), since its `acceptedAnswers[i]` is `[]`; an unanswered question 2 has the `wrong` icon at its legend and its right answer; question 2 of the fourth answer, whose stored picks the `View` cannot show, has no mark
- **AND** in the `AnswerResult` of the teacher's results page an empty `answer[i]`, a `null` element and a question with no valid pick read "No answer" («Нет ответа»), never "Your answer: " with an empty list; question 3 of the first answer is a `right` row with no right-answer line, of the second a `wrong` row with "Your answer: <the option>" and "Right answer: no option"; "no option" is used only for a wrong question whose accepted list is empty

#### Scenario: web-item-test/R6-S4 After a result the picks stay editable, the options carry no marks, and a new send replaces the rows
- **GIVEN** the wrong result of R6-S2 on the lesson page
- **WHEN** the student changes the pick in question 1, restores it, changes it again and presses "Check"
- **THEN** while question 1 differs from its checked picks, no option of it carries a mark, it has no mark icon and no right-answer line, the newly picked row has the usual checked look, question 2 keeps its mark, and the item line is unchanged; restoring the pick brings the mark and line back
- **AND** after the new send is read back the marks and the line follow the new answer, and the old block stays `aria-busy` while the request runs

#### Scenario: web-item-test/R6-S5 Rows that do not line up are not drawn
- **GIVEN** the `AnswerResult` and the `View` of the entry (component tests) with a content of three questions, UI language `en`
- **WHEN** each is given `marks` of two entries, then `acceptedAnswers` of two arrays, then `answer` of two arrays, then a mark that is neither `correct` nor `wrong`, then an accepted list that is not a list of strings, then valid inputs of three questions
- **THEN** for each of the first five the `AnswerResult` renders nothing and the `View` marks nothing (the item line alone stays, the frame's), and for the last three rows and three marked questions are drawn; an `answer[i]` that is not an array is not a reason to hide the rows (that row reads "No answer")
- **AND** neither component throws, also for a content with no question

#### Scenario: web-item-test/R6-S6 A reload shows the stored picks and the result
- **GIVEN** a lesson page whose stored answer for the test item is `[[2], [0, 1], []]` with its result (a component test over the page, and a browser test over the real backend after a reload)
- **WHEN** the page is shown
- **THEN** the options 3 of question 1 and 1 and 2 of question 2 are checked, no message or banner is shown, nothing is announced for the picks, and the questions are marked as the stored `marks` say, with the right answer under a wrong one and no list
- **AND** the `View` is editable, and a stored answer whose indexes no longer exist (out of range, or two picks of a radio question) is fitted by dropping them, with no message until Check and no mark on such a question

#### Scenario: web-item-test/R6-S7 A changed item shows the note and no rows, and the picks that no longer exist are dropped
- **GIVEN** a stored answer sent before the teacher removed an option of question 2 and an option of another question, with `itemChanged` true and the marks and the accepted answers of the snapshot (a component test over the page, and a browser test over the real backend with two sessions), UI language `en` and `ru`
- **WHEN** the page is shown
- **THEN** the frame shows the neutral note "The teacher changed this item after your answer." above the item line, draws no rows and gives the `View` no checked result, so no option or legend is marked and no right answer is shown, while the `View` shows the stored picks that still exist
- **AND** a stored index that no longer exists is dropped silently (nothing checked in its place, no message until Check), and the entry has no `itemChanged` prop

#### Scenario: web-item-test/R6-S8 The rows fit a phone screen in English and Russian
- **GIVEN** a wrong result of a test item of 25 questions with options of 100 letters, single and several answers among them, a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru` (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the result is shown
- **THEN** the questions are marked, a marked row's text wraps beside its icon, the legends and their icons and the right-answer lines wrap anywhere and are never clamped, and the page has no horizontal scroll
- **AND** "Check" is full width below 64rem

#### Scenario: web-item-test/R6-S9 The teacher's results page shows the same rows, with no content language
- **GIVEN** a student's wrong answer to a test item and the teacher's results page `/courses/<courseId>/students/<studentId>/lessons/<lessonId>` at 1280 and 360 CSS px, UI language `en` and `ru`, with the course read failed so the page has no content language and passes `lang` `''` (a component test over `AnswerResultItem` with `lang` `''`, and a browser test that stubs the course read)
- **WHEN** the page is shown
- **THEN** the item shows its rows (marks with hidden words, the question, "Your answer" or "No answer", "Right answer" for a wrong question), the content is `project(payload)` of the stored payload, and no `lang` attribute is set on the texts since the language is `''`
- **AND** a question that no longer lines up draws no rows

#### Scenario: web-item-test/R6-S10 Where the mark and its description sit
- **GIVEN** an answered test item with a single-choice question answered with no pick, a single-choice question answered wrong and a several-answers question answered wrong, and in a second run a `PUT` answering 400 with `errors` `answer[1]` `INVALID_FORMAT` (component tests and a browser test)
- **WHEN** the student reads the controls, picks an option in the first question and presses "Clear choice", unchecks and re-checks an option of the third, and in the second run presses "Check"
- **THEN** the first question has its icon at the legend and its "Not correct" and right answer in the `fieldset` description; the second has them in the description of its checked radio; the third in the `fieldset` description; every radio and checkbox keeps its accessible name, none has `aria-invalid`, and the icons are `aria-hidden`
- **AND** the pick removes the mark of the first question and "Clear choice" brings it back; unchecking removes the mark and right answer of the third and checking the same option again brings them back, in whatever order the options were pressed
- **AND** in the second run question 2 shows its message and no mark, the others keep theirs
- **AND** on a locked item the radios, checkboxes and their texts are dimmed and keep their marks, and the mark icons and right-answer lines are not dimmed
