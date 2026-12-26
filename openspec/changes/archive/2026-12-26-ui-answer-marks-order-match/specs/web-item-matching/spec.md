# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a matching item

After a send and after a reload the matching item SHALL show its stored pairs in the lists and its result under "Check": the item result once and no rows. Each left item is marked in place (web-student-content R5), a wrong one followed by "Right answer: <right>". Nothing is marked when `answer`, `marks` or `acceptedAnswers` do not line up with the left count, or for a changed item. The teacher's results page keeps a row per left item.

#### Scenario: web-item-matching/R6-S1 A correct result has a row for every left item
- **GIVEN** a matching item of the content of R5-S1, answered `["яблоко", "собака", "дом"]` with the result `correct`, `marks` `["correct", "correct", "correct"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per pair" («Результат по парам»): each left item's button is marked correct (a `--border-width-strong` `--color-success-text` border, the `--color-success-background` fill and, inside the button after the text, the `right` icon at `--icon-size-small`, `aria-hidden`), its description the hidden word "Correct", its name and pair badge as before, with no "Right answer" and no "Your match" text
- **AND** the right items and the badges look and read as before a check, the item result word is the only visible word of the result, and no mark is a tab stop: after the lists the only stop is the frame's "Answer again"
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per pair" («Результат по парам») with three rows, one for each left item in the left order: the `right` icon at `--icon-size-small` (`aria-hidden`), the visually hidden word "Correct", the left text in weight 600 and the line "Your match: яблоко" (Russian «Ваша пара: яблоко»), the left text and the stored text each in a span with the content language as `lang`
- **AND** there a correct row has no "Right answer" line, and no row is a tab stop

#### Scenario: web-item-matching/R6-S2 A wrong result marks each left item and gives the right pair under a wrong one
- **GIVEN** a matching item of the content of R5-S1, answered `["яблоко", null, "собака"]` (a stored `null`, which only another API client can leave: the client's `check` never sends one and `itemChanged` does not rewrite the stored answer) with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"]]`, and in a further run whose left, right and stored texts are `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page, under "Not correct" («Неверно») and with no list, "apple" is marked correct; "dog", unpaired with no badge, is marked wrong (the danger tokens and the `wrong` icon) and followed under its button by the muted "Right answer: собака" (Russian «Правильный ответ: собака»); "house" is marked wrong and followed by "Right answer: дом"; a correct item has no such line, no right item is marked, and neither "Your match" nor "Not paired" is shown
- **AND** the right answer stands in a span with the content `lang` as plain text, never clipped or ended with an ellipsis, and in the further run the marked buttons and the right answers show the characters literally, with no `b`, `strong`, `a` or formula element
- **AND** in the `AnswerResult` of the teacher's results page the first row has the `right` icon, "apple" in weight 600 and "Your match: яблоко", the second the `wrong` icon, the hidden word "Not correct", "dog", "Not paired" (Russian «Без пары») in place of the match and the muted line "Right answer: собака", and the third the `wrong` icon, "house", "Your match: собака" and "Right answer: дом"
- **AND** there the left text, the stored text and the right answer are in spans with the content `lang`, never clipped or ended with an ellipsis, a correct row shows none of "Right answer", and in the further run the rows show the texts as literal text nodes (they go through `PlainText`), with no `b`, `strong`, `a` or formula element
- **AND** the strings are the keys `items.matching.result.perPair`, `.yourMatch`, `.notPaired` and `.rightAnswer`, not the keys of the other types; on the lesson page the right answer is `.rightAnswer`

#### Scenario: web-item-matching/R6-S3 After a result the lists stay editable, the buttons carry no marks, and a new send replaces the rows
- **GIVEN** the item of R6-S2 (first run) shown with its result
- **WHEN** the student, without sending, presses "house" (undoing its pair), pairs "dog" with "собака", pairs "house" with "дом", then undoes both, pairs "house" with "собака" again and leaves "dog" unpaired, then pairs "dog" with "дом", and presses "Check"
- **THEN** as soon as a left item's match differs from the checked one that item has no mark, no right answer and no reserved space, while the others keep theirs ("apple" keeps its mark throughout); picking an item alone changes no mark
- **AND** when "house" holds "собака" and "dog" nothing again, their marks and right answers are back with no request, and the "previous answer" line of web-student-content R5-S6 is gone; while some left item differs that line is shown
- **AND** no pair changes the item result or writes the frame's live region, and "Check" has the same label and is enabled
- **AND** the `PUT` carries the new pairs, the old result block stays under the `View` with `aria-busy="true"` while it is held, "apple" keeps its mark, and when the re-read returns, the item result and all marks and right answers come from it and the result word is announced again, also when it is the same

#### Scenario: web-item-matching/R6-S4 Rows that do not line up are not drawn, and a null answer shows "Not paired"
- **GIVEN** `matching` over content with three left items (component and unit tests, one case per row): `marks` null; `marks` of two elements; `acceptedAnswers` of four arrays; checked `answer` of two elements; `marks` not an array; `marks` `["correct", 5, "wrong"]`; `acceptedAnswers` `[["a"], "b", ["c"]]`; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no item and shows no right answer, and neither throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` of three marks, `acceptedAnswers` of three arrays and `answer` of three elements the `AnswerResult` renders the rows of R6-S1 and the `View` its marks; in a row an `answer` element that is `null` shows "Not paired" and a non-string one the same, each with "Right answer: ..." under it when its mark is wrong
- **AND** on the lesson page a stored `null` is marked on the unpaired left item, and a stored element the `View` cannot show leaves its item unpaired with no mark
- **AND** a wrong left item whose accepted list is empty is marked wrong with no right-answer text

#### Scenario: web-item-matching/R6-S5 A reload shows the stored pairs with numbers in left order and the result
- **GIVEN** a lesson with a matching item of four left items whose `GET .../answers` entry holds `answer` `["яблоко", null, "дом", "дерево"]` (three pairs; the content is the left items "apple", "dog", "house", "tree" and the right items "дерево", "дом", "собака", "яблоко") with the result `wrong`, `marks` `["correct", "wrong", "correct", "correct"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"], ["дерево"]]`, and a second matching item with no entry, and `[]` in a second run (a component test, and Playwright against the real backend after a send and a reload)
- **WHEN** the page is shown
- **THEN** the paired left items 1, 3 and 4 and their right items show the badges "1", "2" and "3" (the k-th paired left item is pair k, on both items of the pair), the second left item is unpaired, no message is shown, no item is pending, the stored answer fits, so the View makes no `onAnswer` call, the status regions of the View and the frame say nothing about pairs, and its result block is shown, "apple", "house" and "tree" marked correct and "dog" marked wrong with "Right answer: собака"; the second item shows every item unpaired, no mark and no result, with no "unsaved" marker
- **AND** a pair made afterwards takes the lowest free number (R3-S4): with the left item 2 paired it is "4", and after "undo" of pair 2 the next pair takes "2"
- **AND** the second run gives every item of every matching item unpaired, no mark and no result, and with the stored answers failing to load the items and "Check" are held as web-student-content R4-S14 says, with no mark

#### Scenario: web-item-matching/R6-S6 A changed item shows the note and drops the pairs that no longer exist
- **GIVEN** a matching item answered `["яблоко", "собака", "дом"]` with `itemChanged` true, `marks` and `acceptedAnswers` of three left items, while the teacher has since reworded "собака" to "пёс" (a component test; with the real backend the teacher edits the item through the API), in a second run the item now has four pairs, and in a third run two pairs (the teacher removed "house" and "дом"; "apple" with "яблоко" and "dog" with "собака" remain)
- **WHEN** the page is shown, and in the first run the student then presses "Send"
- **THEN** the neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands inside the result block, above the item result line, the pair of "dog" is dropped ("dog" shows unpaired, no mark and no message until a Send) and the other two pairs stay with their badges "1" ("apple" and "яблоко") and "2" ("house" and "дом")
- **AND** the Send of the first run sends no request: `check` finds "dog" unpaired (the stored "собака" is no longer a right text, so the mount report made it `null`), "dog" is marked "Pair this item." and has focus
- **AND** all three runs show the item result line, no rows, no mark and no right answer, also the first, where the units line up (marks of three, answer of three, three left items); the third run shows the two pairs whose left index and right text still exist, with the badges "1" and "2"
- **AND** a stored text that still exists keeps pointing at the right item now carrying it, the one text the View can show (design.md Risks), and the note is the only warning

#### Scenario: web-item-matching/R6-S7 The rows fit a phone screen in English and Russian
- **GIVEN** a matching item of 25 pairs all wrong, a left and a right of 100 letters (one with no space) among them, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every left item is marked wrong with its icon inside its button on the text's first line, the item texts and the lines "Right answer: ..." («Правильный ответ: ...») wrap anywhere and are not clipped, the item result «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** each right-answer line stands directly under its button, the next item `--space-group` below it, the lists and the messages keep the spacing of R5-S3, and no mark or right answer is a tab stop
- **AND** on the teacher's results page for that answer at 360 and 320 CSS px the left texts, the lines "Your match: ..." («Ваша пара: ...») and "Right answer: ..." are stacked lines that wrap anywhere and are not clipped, the rows stand `--space-group` apart (between the border boxes of two rows) and the lines inside a row no further apart than `--space-adjacent` (computed styles), no row is a tab stop, and the page has no horizontal scroll

#### Scenario: web-item-matching/R6-S8 The teacher's results page shows the same rows, with no content language
- **GIVEN** a teacher's results page (web-course-students R6) over an answers payload with a matching item of the content `{"pairs": [{"left": "apple", "right": "яблоко"}, {"left": "dog", "right": "собака"}]}` in its snapshot, answered `["собака", "яблоко"]` with `marks` `["wrong", "wrong"]` and `acceptedAnswers` `[["яблоко"], ["собака"]]`, a course whose content language cannot be read (`lang` is `''`) and in a second run a content language `en`, UI language `en`
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, the result line "Not correct" and two wrong rows through `AnswerResultItem` ("apple", "Your match: собака", "Right answer: яблоко"; "dog", "Your match: яблоко", "Right answer: собака"), the left items taken from the projected content, with no `correct` and no pair index in the DOM
- **AND** with `lang` `''` no span of the rows carries a `lang` attribute, and in the second run the left, match and right-answer spans carry `en`

#### Scenario: web-item-matching/R6-S9 A left item with an error shows no mark
- **GIVEN** the item of R5-S1 answered `["яблоко", "дом", "собака"]` with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["яблоко"], ["собака"], ["дом"]]` (the checked data of R6-S9 to R6-S11), in a second run with a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `answer[1]` `INVALID_FORMAT`
- **WHEN** in the first run the student undoes the pair of "dog" and presses "Check"; in the second presses "Check", undoes the pair of "dog" and pairs it with "дом" again
- **THEN** in the first run "dog" shows "Pair this item." with the error look and focus, and no mark, mark icon or right answer, while "apple" and "house" keep their marks and right answer
- **AND** in the second run after the 400 "dog" shows its message and no mark while the others keep theirs; undoing the pair removes the message and leaves no mark; pairing "дом" again brings the mark and right answer back

#### Scenario: web-item-matching/R6-S10 What a screen reader gets from a marked left item
- **GIVEN** the item and checked data of R6-S9, in `en` and in `ru`, in a course whose content language is the other of the two
- **WHEN** the items are read by their accessible name and description, and the student presses "Check" and the re-read returns the same result
- **THEN** the names are those without marks ("apple, pair 1", "dog, pair 2"); the description of "apple" is "Correct" («Верно»), of "dog" and "house" "Not correct" («Неверно») followed by "Right answer: собака" or "Right answer: дом"; a right item has no description from a mark
- **AND** the hidden word and the "Right answer" words carry the UI language as `lang` and the right answer the content `lang`, the icons are `aria-hidden`, no item has `aria-invalid`, and the marks add no live region, `role="alert"` or tab stop
- **AND** the result word is written once to the frame's live region, the View's status says nothing about the result, and focus after "Check" is as web-student-content R5 and R4 say, never on `<body>`

#### Scenario: web-item-matching/R6-S11 A send in flight and a locked item keep the marks
- **GIVEN** the item and checked data of R6-S9 with its marks, in separate runs: the `PUT` held; the `PUT` answering 500; the entry with `locked` true (a sent homework); the live lesson whose session has ended
- **WHEN** "Check" is pressed in the first two runs, and the page is shown in the others
- **THEN** every button is disabled and the unchanged left items keep their marks, also after the 500 beside its banner
- **AND** a marked button is dimmed whole, its icon included (`--opacity-disabled`), and the right-answer lines are not dimmed

#### Scenario: web-item-matching/R6-S12 Held-back marks, a partial result and a removed or restarted answer mark nothing
- **GIVEN** an answered matching item, in separate runs: `marks` and `acceptedAnswers` null (attempts left); a `PUT` answering 200 whose re-read fails, then succeeds on "Try again"; a later read of the answers that no longer has the entry; a confirmed "Answer again"
- **WHEN** each state is shown
- **THEN** no item is marked and no right answer is shown: the held-back result is the result line alone, the partial result is that of web-student-content R4-S9, and after the removal and the restart there is no result
- **AND** after "Try again" succeeds the marks and right answers of the new read are shown

#### Scenario: web-item-matching/R6-S13 The marked look holds under a hover and a focus, and no text jumps
- **GIVEN** (Playwright) a matching item answered wrong, at 1280 CSS px
- **WHEN** the result is shown, and the pointer and then the keyboard focus go to a marked left item
- **THEN** each left item has the border colour and fill of its mark, and under a hover keeps its status border
- **AND** the badge and the text start where they started before the check, and the focus ring of the focused marked item is shown whole around it

#### Scenario: web-item-matching/R6-S14 The previews and the teacher's results page mark no item
- **GIVEN** a matching item with a stored answer, shown in the lesson preview, the editor preview and the teacher's results page (component tests)
- **WHEN** each is shown
- **THEN** no button has a mark, mark icon, hidden word or right answer
- **AND** the preview shows no result, and the results page shows the rows of R6-S8
