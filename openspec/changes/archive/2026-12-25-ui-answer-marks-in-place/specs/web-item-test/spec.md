# Spec Delta

## MODIFIED Requirements

### Requirement: R5 The student sends a test answer

The `View` of `test` SHALL be controlled by `answer`, `onAnswer`, `disabled` and `errors` over `number[][]`, the option indexes picked in each question (`[]` for none). It reports the fitted array on mount, the entry sends it as `{answer: value}` with no `check`, a question is a `<fieldset disabled>` while busy or held, a single-choice question has a "Clear choice" button, and a 400 at `answer[i]` marks that question's fieldset with a message.

#### Scenario: web-item-test/R5-S1 The controlled View shows the answer by option index and reports the fitted array
- **GIVEN** the `View` of a test content of three questions (a radio question of 3 options, a checkbox question of 3 options, a radio question of 2 options) with `onAnswer` given (a component test), UI language `en`, and in a second run `ru`
- **WHEN** it is shown with `answer` `undefined`, then with `[[1], [0, 2], []]`, then with `[[5], [0, 0, 7, 2], [0, 1]]`, then, on a fresh mount, with a content of two questions and an answer of that length that fits it, and then rendered again with a content of four questions
- **THEN** with `undefined` nothing is checked and `onAnswer` is called once, on mount, with `[[], [], []]`; with `[[1], [0, 2], []]` the option 2 of question 1 and the options 1 and 3 of question 2 are checked and `onAnswer` is not called
- **AND** with `[[5], [0, 0, 7, 2], [0, 1]]` nothing is checked in question 1 (the index 5 does not exist), the options 1 and 3 of question 2 are checked, and in the radio question 3 only the last valid pick shows; `onAnswer` is called once with the fitted `[[], [0, 2], [1]]`, a rerender with a misfit `answer` calls nothing; on a fresh mount with a content of two questions and a rerender with a content of four questions it is called once with the answer fitted to the question count (missing questions `[]`, extra ones dropped), never twice for the same value, and only when `answer` does not already fit
- **AND** the picks live only in `answer`: the `View` keeps no picks of its own while `onAnswer` is given, and a press before the report effect is not overwritten by the old answer

#### Scenario: web-item-test/R5-S2 A press reports the picks by question in ascending option order
- **GIVEN** the controlled `View` of R5-S1 with `answer` `[[], [], []]` (a component test)
- **WHEN** the student presses the option 3 and then the option 1 of the radio question 1, the options 3, 1 and 2 of the checkbox question 2 in that order, and then the option 1 of question 2 again
- **THEN** `onAnswer` is called after each press with the whole array: the radio press gives `[[2], [], []]` and then `[[0], [], []]` (a radio holds one pick), the checkbox presses give `[[0], [2], []]`, `[[0], [0, 2], []]` and `[[0], [0, 1, 2], []]`, and the last press gives `[[0], [1, 2], []]`; the indexes of a question are always in ascending order
- **AND** the radio group of a question keeps its native keys (ArrowDown moves the checked radio and changes it once, Space toggles a checkbox), with no key handler of the page

#### Scenario: web-item-test/R5-S3 Send sends the picks of every question, `[]` for an unanswered one, with no client check
- **GIVEN** a lesson page with a test item of three questions (radio, checkbox, a radio question with no correct option) over the real backend, and a log of the requests (a browser test; its component part is over a stubbed lesson), UI language `en`
- **WHEN** the student presses "Check" with nothing picked, then picks "run" in question 1 and "red" and "blue" in question 2, then presses "Check"
- **THEN** both presses send a request (no `check` stops a send): the first body is `{"answer": [[], [], []]}` and the second `{"answer": [[0], [0, 2], []]}`, option indexes of the stored order, and the item shows the result of R6
- **AND** the entry has no `answerBody`, so the body is the default `{answer: value}`; the body is the one of the last pick, never `{answer: undefined}` or `null` for an unanswered question

#### Scenario: web-item-test/R5-S4 While busy or held every question is disabled and focus comes back
- **GIVEN** the item of R5-S3 on the lesson page with the `PUT` held (a browser test; the component part is over a stubbed lesson), and in a second run the answers read failing so that the frame is held
- **WHEN** the student presses "Check" with the focus on an option, while the request is pending, and after it ends
- **THEN** while the `PUT` is held every question is a natively disabled `<fieldset>` (so its "Clear choice" button is disabled too) and its rows have `--opacity-disabled`, `cursor: not-allowed` and no hover change, with the checked look kept (a marked row is dimmed whole, its icon included, and keeps its mark look), "Check" is disabled and reads "Checking…" («Проверка…») at its kept width, and the old result block is `aria-busy` and not dimmed
- **AND** after the request ends focus returns to the option that had it (enabled again), else to "Check"; in the held run the fieldsets and "Check" are natively disabled with no busy label; the options use `ui/Choice` unchanged, since the disabled state comes from the fieldset

#### Scenario: web-item-test/R5-S5 A 400 at a question marks its fieldset and shows its message
- **GIVEN** a lesson page with a test item of three questions, a student who loaded it, and then the teacher turns "Several answers are correct" off in question 2 through the API (real backend); the student has picked two options in question 2 and one option in each of the others and presses "Check" with the mouse (a browser test), UI language `en`, and in a second run `ru`
- **WHEN** the 400 arrives at `answer[1]`
- **THEN** only the fieldset of question 2 is marked: it has `aria-invalid="true"`, `tabindex="-1"` and an `aria-describedby` naming its hint and its message; the message stands under the options of that question (inside the fieldset, via `ui/UnitMessages` with `inset`: the alert icon and danger `--text-small` text, no number, no `role="alert"`), its text starting at the same inline position as the text of the option rows (within 1 CSS px, measured at 1280 and at 360 CSS px), and reads "This answer is not valid. Reload the lesson and answer this question again." («Этот ответ недопустим. Загрузите урок заново и снова ответьте на этот вопрос.»)
- **AND** focus is on that fieldset (the frame's first `[aria-invalid="true"]`); the test asserts the focus and the message and does not assert a focus ring, since `:focus-visible` shows a ring on a script focus only after a keyboard press, so the message is the visible cue, never colour alone (icon and text)
- **AND** the option rows get no danger border (a fieldset has no edge), the picks stay, no banner is shown and no other question is marked

#### Scenario: web-item-test/R5-S6 A message clears when its question's picks change
- **GIVEN** the `View` with `errors` `{1: ["INVALID_FORMAT"], 2: ["INVALID_TYPE"]}` over a content of three questions (a component test, `en` and `ru`); the browser run with several marked questions is R5-S9
- **WHEN** the component run shows the `View`, and then the student changes a pick of question 2, and then the frame gives a new `errors` object with the same codes
- **THEN** at first the fieldsets of questions 2 and 3 are marked, each with its message (every code at `answer[i]` reads the not-valid text of R5-S5, since the backend gives only INVALID_TYPE and INVALID_FORMAT there) and `aria-describedby` naming its hint and message; after the change question 2 has no `aria-invalid`, no `tabindex`, no message and its `aria-describedby` names the hint only, question 3 stays marked, and the next `errors` value marks both again
- **AND** the record of changed questions is derived during render from the identity of `errors`, never in an effect, so the frame's focus in the commit that applies the errors finds the marked fieldset

#### Scenario: web-item-test/R5-S7 A 400 at the answer, a missing item, a locked answer and any other failure are the frame's banners
- **GIVEN** the item of R5-S3 and the failures: a 400 at `answer` (the teacher added a question after the load, so the length is wrong), a 404, a 409 locked answer, a 413 and a network error, on the real backend or stubs
- **WHEN** the student presses "Check"
- **THEN** a 400 at `answer` shows the frame's item-changed banner with "Reload" (web-student-content R4-S11), no fieldset is marked and no message is shown; the other failures show the banners of web-student-content R4-S12 and R4-S13
- **AND** the picks stay in every case, and the entry adds no text of its own for these

#### Scenario: web-item-test/R5-S8 Enter on an option sends natively and the entry adds no key handler
- **GIVEN** the lesson page of R5-S3 in Chromium and in WebKit (a browser test)
- **WHEN** the student focuses a radio and then a checkbox and presses Enter
- **THEN** the form submits as it does for "Check" (a request is sent with the picks as they stand) and a result line appears, since the native radio and checkbox submit a form on Enter
- **AND** the entry has no `keydown` handler on the options, and Space and ArrowDown behave as in R3-S7

#### Scenario: web-item-test/R5-S9 The questions, messages and Send fit a phone in English and Russian
- **GIVEN** a test item of 25 questions with options of 100 letters with no space, and a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, with a 400 at several questions (a browser test, `phone-chrome` and `phone-safari`: the teacher turns "Several answers are correct" off in questions 2, 3 and 25 through the API after the page loaded, and the student has picked two options in each)
- **WHEN** the page is shown and the 400 is read
- **THEN** the fieldsets and rows are full width in one column, the messages wrap, "Check" is full width below 64rem, the page has no horizontal scroll, and the marked fieldset that has focus is not hidden by the tab bar
- **AND** a touch pointer shows no sticky hover border and the rows keep at least `--control-height`

#### Scenario: web-item-test/R5-S10 "Clear choice" clears a single-choice question in the answer form and nowhere else
- **GIVEN** the controlled `View` of R5-S1 (a component test, UI language `en` and `ru`), and in a browser test the item of R5-S3 with a question 3 that has no correct option, over the real backend
- **WHEN** the student looks at the questions with nothing picked, picks an option of question 1 (radio) and presses "Clear choice" («Сбросить выбор») of that question, picks again and presses "Check", reloads, and the `View` is shown without `onAnswer` (the editor preview and the lesson preview page)
- **THEN** each radio question holds one muted word button "Clear choice" (`type="button"`, named by the fieldset's group) under its options and the right-answer line or message, natively `disabled` while nothing is picked in that question, while busy and while held; a checkbox question has none; the press calls `onAnswer` once with the whole array and `[]` for that question, the other questions keep their picks, the radios are all unchecked, the button is `disabled` again, and focus is on the first radio of that question (not on `<body>`, not on the disabled button)
- **AND** a pick of question 3 sent and then cleared and sent again is right (`[]` is the right answer of a question with no correct option, R6-S3); after a reload the stored pick is checked and "Clear choice" is enabled; a press of it is a change of the question's picks, so it clears that question's message (R5-S6)
- **AND** the button is in the Tab order after its radio group and before the next fieldset, is at least `--control-height` high for a touch pointer, shows its focus ring whole and never touching a row or "Check", is `--space-inline` below the last of the options, the right-answer line and the message, carries no key handler, and the `View` without `onAnswer` has no "Clear choice" at all

### Requirement: R6 The result and the stored answer of a test item

A test item SHALL give the student no result rows. After a result each question is marked in place (web-student-content R5): single choice on the picked option, or at the legend with no pick; several answers at the legend only, options unmarked; a wrong question with "Right answer: ..." under its options. After a reload the stored picks are checked; a changed item has the frame's note and no marks. The teacher's results page draws one stacked `ui/ResultRows` row per question.

#### Scenario: web-item-test/R6-S1 A correct result has a row for every question
- **GIVEN** a lesson page with a test item (question 1 radio "Which word is a verb?" with "run" right; question 2 checkbox "Pick the colours" with "red" and "blue" right), an answer sent with "run", "red" and "blue", UI language `en`, and in a second run `ru` with a Russian item (a component test over a stubbed lesson, and a browser test over the real backend)
- **WHEN** the result is read back
- **THEN** the item line is "Correct" (icon and word) with no list "Result per question"; in question 1 the row of "run" is marked correct (success border and fill instead of the accent look, the `right` icon at its end) and the other options are not; in question 2 the `right` icon stands after the legend and every option keeps its look; there is no "Right answer" text
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per question" («Результат по вопросам») of two `layout="stacked"` rows, one `ResultRow` each: a `right` icon with the hidden word "Correct", the question text in weight 600, and "Your answer: red and blue" («Ваш ответ: красный и синий»), question 1 "Your answer: run", no "Right answer" line; the lists are joined with the conjunction of `Intl.ListFormat` in the content language (the UI language when the content language is malformed), the texts go through `PlainText` with the content `lang`, and `src/items/test/` holds no CSS rule for rows or messages: they are the CSS of `ui/ResultRows` and `ui/UnitMessages`

#### Scenario: web-item-test/R6-S2 A wrong result marks each question and gives the right options under a wrong one
- **GIVEN** the item of R6-S1 with an answer of "table" in question 1 and "red" in question 2, and a third question with an answer of an empty list, a real backend, UI language `en` and in a second run `ru`
- **WHEN** the result is read back
- **THEN** the item line is "Not correct" with no list; in question 1 the row of "table" is marked wrong (danger border and fill, the `wrong` icon), "run" is not marked, and "Right answer: run" stands under the options; in question 2 the `wrong` icon stands after the legend, neither "red" nor "blue" has status colours, and "Right answer: red and blue" stands under the options; the right options are the texts of `acceptedAnswers[i]` in the stored order, joined as in R6-S1, in a span with the content `lang` inside a line with the UI `lang`
- **AND** a correct question has no "Right answer" line, the line wraps anywhere and is never clamped, and every text is shown literally
- **AND** the `AnswerResult` of the teacher's results page shows the same facts as rows: question 1 `wrong` (the `wrong` icon in the danger text colour, the hidden word "Not correct") with "Your answer: table" and the muted "Right answer: run", question 2 `wrong` with "Your answer: red" and "Right answer: red and blue", the rows `--space-group` apart and the lines of a row at most `--space-adjacent` apart, their text wrapping anywhere, never clamped and shown literally

#### Scenario: web-item-test/R6-S3 An unanswered question reads "No answer" and a question with no correct option has its own wording
- **GIVEN** a test item whose single-choice question 3 has no correct option, answers of `[[0], [0, 2], []]` (right: the third question is right with nothing chosen), and of `[[0], [0, 2], [1]]` (wrong), a wrong answer with question 2 unanswered, and a wrong answer `[[0], [7, 9], []]` whose indexes of question 2 no longer exist in the content, UI language `en`, in a second run `ru` (component tests over the entry, a browser test over the real backend)
- **WHEN** the results are read back
- **THEN** on the lesson page question 3 of the first answer has the `right` icon at its legend, no marked option and no right-answer line; of the second its picked option is marked wrong with "Right answer: no option" («Правильный ответ: ни один вариант»), since its `acceptedAnswers[i]` is `[]`; an unanswered question 2 has the `wrong` icon at its legend and its right answer; question 2 of the fourth answer, whose stored picks the `View` cannot show, has no mark
- **AND** in the `AnswerResult` of the teacher's results page an empty `answer[i]`, a `null` element and a question with no valid pick read "No answer" («Нет ответа»), never "Your answer: " with an empty list; question 3 of the first answer is a `right` row with "No answer" and no right-answer line, of the second a `wrong` row with "Your answer: <the option>" and "Right answer: no option"; "no option" is used only for a wrong question whose accepted list is empty

#### Scenario: web-item-test/R6-S4 After a result the picks stay editable, the options carry no marks, and a new send replaces the rows
- **GIVEN** the wrong result of R6-S2 on the lesson page
- **WHEN** the student changes the pick in question 1, restores it, changes it again and presses "Check"
- **THEN** while question 1 differs from its checked picks, no option of it carries a mark, it has no mark icon and no right-answer line, the newly picked row has the usual checked look, question 2 keeps its mark, the item line is unchanged and no message is shown; restoring the pick brings the mark and line back
- **AND** after the new send is read back the marks and the line follow the new answer, and the old block stays `aria-busy` while the request runs

#### Scenario: web-item-test/R6-S5 Rows that do not line up are not drawn
- **GIVEN** the `AnswerResult` and the `View` of the entry (component tests) with a content of three questions, UI language `en`
- **WHEN** each is given `marks` of two entries, then `acceptedAnswers` of two arrays, then `answer` of two arrays, then a mark that is neither `correct` nor `wrong`, then an accepted list that is not a list of strings, then valid inputs of three questions
- **THEN** for each of the first five the `AnswerResult` renders nothing and the `View` marks nothing (the item line alone stays, the frame's), and for the last three rows and three marked questions are drawn; an `answer[i]` that is not an array is not a reason to hide the rows (that row reads "No answer")
- **AND** the check uses `isMarkList` and `isAcceptedList` of `items/resultUnits.ts`, and neither component throws, also for a content with no question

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
- **GIVEN** a wrong result of a test item of 25 questions with options of 100 letters, single and several answers among them, a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, and the teacher's results page for that answer at 360 CSS px (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the result is shown
- **THEN** the questions are marked, a marked row's text wraps beside its icon, the legends and their icons and the right-answer lines wrap anywhere and are never clamped, and the page has no horizontal scroll
- **AND** "Check" is full width below 64rem
- **AND** on the teacher's results page the rows are one column, the question texts, answers and right-answer lines wrap anywhere and are never clamped, the text of a row starts under the result word, and the page has no horizontal scroll

#### Scenario: web-item-test/R6-S9 The teacher's results page shows the same rows, with no content language
- **GIVEN** a student's wrong answer to a test item and the teacher's results page `/courses/<courseId>/students/<studentId>/lessons/<lessonId>` at 1280 and 360 CSS px, UI language `en` and `ru`, with the course read failed so the page has no content language and passes `lang` `''` (a component test over `AnswerResultItem` with `lang` `''`, and a browser test that stubs the course read)
- **WHEN** the page is shown
- **THEN** the item shows its rows (marks with hidden words, the question, "Your answer" or "No answer", "Right answer" for a wrong question), the content is `project(payload)` of the stored payload, and no `lang` attribute is set on the texts since the language is `''`
- **AND** no code of the page changes, and a question that no longer lines up draws no rows

#### Scenario: web-item-test/R6-S10 Where the mark and its description sit
- **GIVEN** an answered test item with a single-choice question answered with no pick, a single-choice question answered wrong and a several-answers question answered wrong, and in a second run a `PUT` answering 400 with `errors` `answer[1]` `INVALID_FORMAT`, and in a third run the item is `locked` with the stored answer of the first (component tests and a browser test)
- **WHEN** the student reads the controls, picks an option in the first question and presses "Clear choice", unchecks and re-checks an option of the third, in the second run presses "Check", and in the third looks at the page
- **THEN** the first question has its icon at the legend and its "Not correct" and right answer in the `fieldset` description; the second has them in the description of its checked radio; the third in the `fieldset` description; every radio and checkbox keeps its accessible name, none has `aria-invalid`, and the icons are `aria-hidden`
- **AND** the pick removes the mark of the first question and "Clear choice" brings it back; unchecking removes the mark and right answer of the third and checking the same option again brings them back, in whatever order the options were pressed
- **AND** in the second run question 2 shows its message and no mark, the others keep theirs
- **AND** in the third run every radio and checkbox row has `--opacity-disabled`, a marked row whole with its icon (R5-S4), and keeps its mark, while the legend icons and the right-answer lines are not dimmed
