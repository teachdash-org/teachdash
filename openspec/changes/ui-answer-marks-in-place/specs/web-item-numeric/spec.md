# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a numeric item

A numeric item SHALL give the student no result rows. After a result each field is marked in place (web-student-content R5), a wrong one with "Right answer: ..." (the number with its unit) under it. After a reload the stored texts fill the fields; a changed item has the frame's note and no marks. The teacher's results page draws one stacked `ui/ResultRows` row per question: mark, question, "Your answer: ..." or "No answer", and the right answer when wrong.

#### Scenario: web-item-numeric/R6-S1 A correct result has a row for every question
- **GIVEN** a lesson page with a numeric item (question 1 "A train covers 120 km in 2 hours. How fast is it?", unit "km/h", right answer 60 with the tolerance 0.5; question 2 "Freezing point of the solution?", right answer -0.5 with the tolerance 0.1; question 3 "How many wheels does a car have?", right answer 4), an answer sent as `["59,5", "-0,5", "4"]`, UI language `en`, and in a second run `ru` with a Russian item (a component test over a stubbed lesson, and a browser test over the real backend)
- **WHEN** the result is read back
- **THEN** the item line is "Correct" with no list "Result per question"; each field is marked correct (success border and fill, the `right` icon after the unit, or after the field when there is none), and there is no "Right answer" text
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per question" («Результат по вопросам») of three `layout="stacked"` rows, one `ResultRow` each: a `right` icon with the hidden word "Correct", the question text in weight 600, and "Your answer: 59,5 km/h" (the typed text, U+00A0, the unit; question 2 reads "Your answer: -0,5" with no unit), no "Right answer" line; the number and the unit are one `<span>` with the content `lang` (no `lang` attribute when the content language is `''`), the texts go through `PlainText`, and the entry's CSS holds no rule for the rows or messages: they are the CSS of `ui/ResultRows` and `ui/UnitMessages`

#### Scenario: web-item-numeric/R6-S2 A wrong result marks each question and gives the right number with its unit under a wrong one
- **GIVEN** the item of R6-S1 with an answer of `["58", "-0,5", "5"]`, a real backend, UI language `en`, and in a second run `ru`
- **WHEN** the result is read back
- **THEN** the item line is "Not correct" with no list; field 1 is marked wrong (danger border and fill, the `wrong` icon after "km/h") with "Right answer: 60 ± 0.5 km/h" under it; field 2 is marked correct; field 3 is marked wrong with "Right answer: 4" (a zero tolerance gives the number alone, with no unit)
- **AND** the right-answer text is the backend's `acceptedAnswers` text as given (a dot as the decimal separator, also in `ru`, and "±" with a space on each side), the unit follows it after U+00A0 in a span with the content `lang`, the frontend never compares an answer with the right one, the line wraps anywhere and is never clamped, and every text is shown literally
- **AND** the `AnswerResult` of the teacher's results page shows the same facts as rows (question 1 `wrong` with "Your answer: 58 km/h" and the muted "Right answer: 60 ± 0.5 km/h", question 2 `right` with no "Right answer" line, question 3 `wrong` with "Your answer: 5" and "Right answer: 4"), the rows `--space-group` apart, the lines of a row at most `--space-adjacent` apart, their text wrapping anywhere, never clamped and shown literally

#### Scenario: web-item-numeric/R6-S3 An unanswered question reads "No answer"
- **GIVEN** stored answers of `["59,5", null, "4"]`, of `["59,5", "", "4"]`, of `["59,5", 7, "4"]` and of `["<b>1</b>", null, "4"]` (a stored text with markup, which an API client may have sent), each with its marks (the second question wrong) and `acceptedAnswers`, UI language `en`, in a second run `ru` (component tests over the entry; a browser test of the stored `null` over the real backend, since an API client may send it)
- **WHEN** the results are read back
- **THEN** on the lesson page field 2 is empty; for `null` and `""` it is marked wrong with "Right answer: -0.5 ± 0.1" (the question has no unit), and for 7, which the field cannot show, it has no mark; `<b>1</b>` stands in field 1 as those characters, with no markup drawn
- **AND** in the `AnswerResult` of the teacher's results page a `null`, an empty text and a non-string element read "No answer" («Нет ответа») with the `wrong` icon and the right answer, `<b>1</b>` is shown literally, and a row never reads "Your answer: " with an empty text

#### Scenario: web-item-numeric/R6-S4 After a result the fields stay editable, carry no marks, and a new send replaces the rows
- **GIVEN** the wrong result of R6-S2 on the lesson page
- **WHEN** the student changes field 1 to "59", back to "58", to "58 " with a trailing space, to "58.0", to "60", and presses "Check"
- **THEN** only "58" shows the mark and right answer of field 1; each other text removes them, the other fields keep their marks, the item line is unchanged and no message is shown; the field keeps focus and the caret through these changes
- **AND** after the new send is read back the marks and the line follow the new answer, and the old block stays `aria-busy` while the request runs

#### Scenario: web-item-numeric/R6-S5 Rows that do not line up are not drawn, and a left-out question has no row
- **GIVEN** the `AnswerResult` and the `View` of the entry (component tests) with a content of three questions, UI language `en`, and in a further run the content that `project` returns for a stored payload whose second question has a blank text (`at` 0 and 2, `count` 3)
- **WHEN** each is given `marks` of two entries, then `acceptedAnswers` of two lists, then `answer` of two texts, then `answer` that is not an array, then a mark that is neither `correct` nor `wrong`, then an accepted list that is not a list of strings, then valid inputs of three questions; and in the further run valid inputs of three stored slots
- **THEN** for each of the first six the `AnswerResult` renders nothing and the `View` marks nothing (the item line alone stays, the frame's), and for the last of the first run three rows and three marks are drawn; an `answer[i]` that is not a string is not a reason to hide the rows (that row reads "No answer")
- **AND** in the further run two rows and two marked fields are drawn, for the stored indexes 0 and 2, each with its own mark, accepted text and answer by `at`, and none for the left-out slot; the check uses `isMarkList` and `isAcceptedList` of `items/resultUnits.ts` against `count`, and neither component throws, also for a content with no question

#### Scenario: web-item-numeric/R6-S6 A reload shows the stored texts and the result
- **GIVEN** a lesson page whose stored answer for the numeric item is `["59,5", "-0.5", ""]` with its result (a component test over the page, and a browser test over the real backend after a reload)
- **WHEN** the page is shown
- **THEN** the fields hold `59,5`, `-0.5` and nothing, exactly as typed (the comma stays), no message or banner is shown, nothing is announced for the texts, and each field, the empty one too, is marked as the stored `marks` say, with no list
- **AND** the `View` is editable, and a stored text that is not valid (a number the check refuses) is shown as it is and is refused by the check only at the next send

#### Scenario: web-item-numeric/R6-S7 A changed item shows the note and no rows, and the fields keep their stored index
- **GIVEN** a stored answer sent before the teacher added a question at the end and, in a second run, removed the last question, with `itemChanged` true and the marks and the accepted answers of the snapshot (a component test over the page, and a browser test over the real backend with two sessions), UI language `en` and `ru`
- **WHEN** the page is shown
- **THEN** the frame shows the neutral note "The teacher changed this item after your answer." above the item line, draws no rows and gives the `View` no checked result, while the `View` fills each field from the stored slot of its stored index, a question added at the end with an empty field and a slot of a removed question dropped
- **AND** no field is marked and no right answer is shown until the next send, and the entry has no `itemChanged` prop; the match is by stored index, so an edit in the middle of the list would shift a stored text onto another question, and the note is the only warning

#### Scenario: web-item-numeric/R6-S8 The rows fit a phone screen in English and Russian
- **GIVEN** a wrong result of a numeric item of 25 questions with texts of 500 characters with a word of 100 letters, units of 20 letters and right answers with a long tolerance, a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, and the teacher's results page for that answer at 360 CSS px (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the result is shown
- **THEN** every field is marked with its icon inside the column, the question texts, units and right-answer lines wrap anywhere and are never clamped, and the page has no horizontal scroll
- **AND** "Check" is full width below 64rem
- **AND** on the teacher's results page the rows are one column, the question texts, answers and right-answer lines wrap anywhere and are never clamped, the text of a row starts under the result word, and the page has no horizontal scroll

#### Scenario: web-item-numeric/R6-S9 The teacher's results page shows the same rows
- **GIVEN** a student's wrong answer to a numeric item and the teacher's results page `/courses/<courseId>/students/<studentId>/lessons/<lessonId>` at 1280 and 360 CSS px, UI language `en` and `ru`, and in a run with the course read failed so the page has no content language and passes `lang` `''` (a component test over `AnswerResultItem` with `lang` `''` and `en`, and a browser test that stubs the course read)
- **WHEN** the page is shown
- **THEN** the item shows its rows (marks with hidden words, the question, "Your answer" or "No answer", "Right answer" with the unit for a wrong question), with no `View` above them; the content is `project(payload)` of the stored payload, including its `at` and `count`, so the marks line up with the stored indexes, and no `lang` attribute is set on the texts when the language is `''`
- **AND** no code of the page changes, and a question that no longer lines up draws no rows

#### Scenario: web-item-numeric/R6-S10 A refused field shows no mark
- **GIVEN** a numeric item answered with a wrong `""` in field 3 (sent by an API client), and in a second run its own stored answer `["58", "-0,5", "4"]` with `marks` `["wrong", "correct", "correct"]` and a `PUT` answering 400 with `errors` `answer[0]` `INVALID_FORMAT`
- **WHEN** in the first run the student presses "Check"; in the second presses "Check" with every field unchanged, then edits field 1 and restores its text
- **THEN** in the first run field 3 shows its message and no mark or right answer while the other fields keep theirs, and no field with a mark has `aria-invalid`
- **AND** in the second run field 1 shows its message and no mark; the edit removes the message and leaves no mark; the restored text brings the mark back
