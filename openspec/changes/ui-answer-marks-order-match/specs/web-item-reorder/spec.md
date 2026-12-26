# Spec Delta

## MODIFIED Requirements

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
