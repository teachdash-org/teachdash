# Spec Delta

## MODIFIED Requirements

### Requirement: R5 The result view shows the marks and the right answers

An answered item SHALL show its result once as an icon and a word. Gap fill, and types whose result requirement says so, mark each unit in place; other types and the teacher's page draw `AnswerResult` rows. Null or misaligned `marks`, or `itemChanged` (with a note), give neither. A result mark, unlike the error mark of R4, shows only while its unit holds the checked value with no error, and never on a partial result. An edit adds a "previous answer" line.

#### Scenario: web-student-content/R5-S1 The three results are an icon and a word
- **GIVEN** answers entries with the result `correct`, `wrong` and `unchecked` for three items of a test registry whose entries have an `AnswerResult` (a component test; gap fill never has `unchecked`)
- **WHEN** the page is shown, in `en` and in `ru`
- **THEN** the item result is one line under the send row, or under the `View` when the answer is right and no button is shown (R4-S21): the `right` icon at `--icon-size` and "Correct" (Russian «Верно») in `--color-success-text`, the `wrong` icon and "Not correct" («Неверно») in `--color-danger-text`, the `clock` icon and "Waiting for the teacher" («Ждёт проверки учителем») in `--color-neutral-text`, the word at `--text-base` and weight 600, with no fill
- **AND** each result word is visible once for the item: neither a row of the per-unit result nor a mark in place adds a second visible word

#### Scenario: web-student-content/R5-S2 The gap-fill result has a row for every gap
- **GIVEN** a gap-fill item of two gaps answered `["cat", "dog"]` with `marks` `["correct", "wrong"]` and `acceptedAnswers` `[["cat", "kitty"], ["mat", "rug"]]`, `itemChanged` false, and in a second run a gap answered `""` and marked `wrong`
- **WHEN** the lesson page is shown, in `en` and in `ru`
- **THEN** under the item result "Not correct" there is no list "Result per gap"; in the text, the input "Gap 1" is marked correct (a `--border-width-strong` `--color-success-text` border, the `--color-success-background` fill, and after it the `right` icon at `--icon-size-small`, `aria-hidden`) and "Gap 2" is marked wrong (the same with the danger tokens and the `wrong` icon)
- **AND** directly after the icon of "Gap 2", and before the next word of the text, stands "Right answer: mat or rug" (Russian «Правильный ответ: mat or rug») muted at `--text-base`; nothing of the kind follows "Gap 1"; in the second run the empty input is marked wrong and followed by its right answer
- **AND** marking moves no typed text inside an input
- **AND** the `AnswerResult` of gap fill, drawn by the teacher's results page (a component test over `content`, `answer`, `marks`, `acceptedAnswers` and `lang`), is still an ordered list named "Result per gap" («Результат по пропускам») with a row for every gap, whatever the item result: the mark icon at `--icon-size-small`, the hidden word "Correct" or "Not correct", "Gap n" in weight 600 and the answer sent in the content `lang`; a wrong row adds the muted line "Right answer: mat or rug", a correct row adds none, and an empty sent answer shows the label alone, with its right answer when wrong, and no row is a tab stop
- **AND** with a hover pointer, an input under the pointer keeps its success or danger border colour (computed style)

#### Scenario: web-student-content/R5-S3 The right answers of a gap are listed in the content language
- **GIVEN** a wrong gap with `acceptedAnswers` `[["котёнок", "кот", "кошка"]]` in a course whose content language is `ru` with the UI language `en`, and in a second run one accepted answer, and in a third run an accepted answer of 200 characters without spaces at 360 CSS px
- **WHEN** the result is shown, on the lesson page and by the `AnswerResult` of the teacher's results page
- **THEN** both read "Right answer: котёнок, кот или кошка" (the list joined by `Intl.ListFormat` of the content language, type disjunction, in a span with `lang="ru"`), the second run "Right answer: кот", and the third wraps without a horizontal scroll
- **AND** the answers are never clipped or ended with an ellipsis, they are shown as plain text, and a correct gap shows no right answer
- **AND** a wrong gap, dropdown gap or word-box gap whose accepted list is empty is marked wrong with no right-answer text

#### Scenario: web-student-content/R5-S4 Units that do not line up, or marks that are null, show the item result alone
- **GIVEN** gap fill over content with two gaps (component and unit tests, one case per row): `marks` null; `marks` of one element; `acceptedAnswers` null; `acceptedAnswers` of three arrays; checked `answer` of one string; `marks` not an array; `marks` `["correct", 5]`; `acceptedAnswers` `[["a"], "b"]`; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no gap and shows no right answer, and neither throws, so the lesson page keeps the inputs and shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` `["correct", "wrong"]`, `acceptedAnswers` of two arrays and `answer` of two strings the `AnswerResult` renders the rows and the `View` the marks of R5-S2

#### Scenario: web-student-content/R5-S5 A changed item shows a note
- **GIVEN** an entry with `itemChanged` true, `marks` and `acceptedAnswers` of one gap and `answer` of one string, while the item now has two gaps, and in a second run the item now has one gap, the same as the stored answer
- **WHEN** the page is shown
- **THEN** a neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands above the result block in both runs
- **AND** both runs show the item result line, no rows, no mark and no right answer, although in the second the units line up; the inputs show the stored answer, in the first run fitted to two gaps (the second empty)
- **AND** with `itemChanged` false no note is shown

#### Scenario: web-student-content/R5-S6 The result belongs to the stored answer, not to what is typed
- **GIVEN** the item of R5-S2 shown with its result, and the student then types "dogs" into "Gap 2" without sending, restores "dog", types "dog " with a trailing space, then "cats" into "Gap 1", then "dogs" into "Gap 2", and presses "Check"
- **WHEN** each of these happens
- **THEN** a gap whose text differs from the checked one, by a trailing space too, has no mark and no right answer, and the other gap keeps its own; restoring the text brings the mark and the right answer back with no request; the result line does not change and the live region is not written
- **AND** while some gap differs, the first line of the result block is "Result of your previous answer" (Russian «Результат предыдущего ответа»), muted (`--color-text-muted`) at `--text-base`, with no role and no live region, and it is absent while every gap holds its checked text; the result line and comment below keep their full colour
- **AND** after the press of "Check" the line stays with the old block while the request is in flight and is gone when the new result is shown

#### Scenario: web-student-content/R5-S7 The result fits a phone screen in Russian
- **GIVEN** a gap-fill item of 25 gaps all wrong with accepted answers of 20 characters each, in `ru`, and in a second run in `en`
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every gap is marked wrong, the inputs, their icons and the lines «Правильный ответ: …» wrap inside the column and are not clipped, the item result «Ждёт проверки учителем» or «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** no mark and no right answer is a tab stop

#### Scenario: web-student-content/R5-S8 A malformed language and an unknown result never break the result
- **GIVEN** a wrong gap with `acceptedAnswers` `[["cat", "kitty"]]` and a content `lang` that is malformed (`"e n"`), the UI language `en`, and in a second run an answers entry whose `result` is the string `"other"`
- **WHEN** the result is shown, on the lesson page and by the `AnswerResult`
- **THEN** in the first run the right answers are listed with the format of the UI language ("Right answer: cat or kitty") and nothing throws
- **AND** in the second run no item result line is shown, the rest of the item is shown as usual, and nothing throws

#### Scenario: web-student-content/R5-S9 The row text starts where the result word starts
- **GIVEN** answered gap-fill, dropdown and matching items with a `correct` and a `wrong` mark in each on the teacher's results page, and on the student's lesson page those of them whose type shows rows there, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the result is shown
- **THEN** in every row every line (the label line, matching's "Your match" line and, for a wrong mark, the right-answer line) starts at the same horizontal position as the word of the item result line above the rows
- **AND** each row's mark icon stays at `--icon-size-small` and is centred under the icon of the item result line

#### Scenario: web-student-content/R5-S10 A changed gap-fill item shows no rows
- **GIVEN** (Playwright against the real backend) a gap-fill item of two gaps answered `["cat", "dog"]`, and the teacher then swaps the two gaps, so the counts still line up
- **WHEN** the student opens the lesson
- **THEN** the note of R5-S5 and the item result line are shown, with no list "Result per gap", no mark on either input and no "Right answer" text
- **AND** the two inputs still hold "cat" and "dog"

#### Scenario: web-student-content/R5-S11 The previous-answer line for every kind of result
- **GIVEN** in turn: a right answer (R4-S21); a partial `correct` result with a failed re-read (R4-S9); a free-text answer waiting for the teacher with a comment; and an entry with `itemChanged` true
- **WHEN** the student edits the answer
- **THEN** in the first three the line of R5-S6 is first in the result block, above the result line, and the rest of the block is unchanged; in the first two "Check" is back (R4-S22), and restoring the answer removes the line and hides it again
- **AND** in the first, a gap fill of two right gaps, only the edited gap loses its mark
- **AND** with `itemChanged` true only the note of R5-S5 is shown, with no previous-answer line

#### Scenario: web-student-content/R5-S12 A unit error wins over the mark
- **GIVEN** the item of R5-S2 shown with its marks, both inputs unchanged, and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[1]", "code": "TOO_LONG"}]`
- **WHEN** the student presses "Check", and later presses it again with the `PUT` held
- **THEN** after the 400 "Gap 2" shows the error of R4-S10 (`aria-invalid`, its message, focus) and no mark, mark icon or right answer, and "Gap 1" keeps its mark
- **AND** typing another text and restoring "dog" leaves the error and no mark; when the next send starts the error goes and, the text being the checked one, the mark and right answer of "Gap 2" are back

#### Scenario: web-student-content/R5-S13 Held-back marks and a partial result show no mark
- **GIVEN** an answered gap-fill item whose entry has `marks` null and `acceptedAnswers` null (the backend holds them back while attempts are left), and in a second run an item with marks shown whose new send answers 200 and whose re-read fails, then succeeds on "Try again"
- **WHEN** each result is shown
- **THEN** in the first run the inputs look as before a send, with no icon, hidden word or right answer, and the result line stands alone, with no list
- **AND** in the second run, after the failed re-read, no input is marked (the older marks belong to an older send) and the partial result of R4-S9 is shown; after "Try again" succeeds the marks and right answers of the new read are shown

#### Scenario: web-student-content/R5-S14 A send keeps the marks of the unchanged units
- **GIVEN** the item of R5-S2 with "Gap 2" changed to "dogs", and in separate runs: the `PUT` held; the `PUT` answering 500; the `PUT` answering 200 and the re-read bringing both gaps `correct`
- **WHEN** the student presses "Check"
- **THEN** while the request is held "Gap 1" keeps its mark and "Gap 2" has none, and after the 500 the same holds with the banner
- **AND** after the 200 and the re-read both inputs are marked from the new read at once

#### Scenario: web-student-content/R5-S15 "Answer again" clears the marks and a locked item keeps them readable
- **GIVEN** the item of R5-S2 shown with its marks, and in a second run the same entry with `locked` true
- **WHEN** in the first run the student confirms "Answer again" and the delete answers 204, and in the second the page is shown
- **THEN** in the first run the empty inputs have no mark, icon, hidden word or right answer, and no accessible description from them
- **AND** in the second run the inputs are disabled and dimmed, each still has its mark, and the icons and the right answer are not dimmed

#### Scenario: web-student-content/R5-S16 What a screen reader gets from a mark
- **GIVEN** the item of R5-S2, in `en` and in `ru`, in a course whose content language is the other of the two
- **WHEN** the inputs are read by their accessible name and description
- **THEN** the names are "Gap 1" and "Gap 2" (Russian «Пропуск 1», «Пропуск 2»), as without marks; the description of "Gap 1" is "Correct" («Верно») and that of "Gap 2" is "Not correct" («Неверно») followed by "Right answer: mat or rug"
- **AND** no input has `aria-invalid`, the icons are `aria-hidden`, no element of a mark has `role="alert"` or a live region, the page has the same live regions as without marks, and the marks add no tab stop
- **AND** for every type that marks in place, inside a content paragraph too, the hidden word and the "Right answer" words carry the UI language as `lang`, and the right answers that are content stand in a span with the content `lang`

#### Scenario: web-student-content/R5-S17 Focus and the caret stay when a mark goes and returns
- **GIVEN** (Playwright) the item of R5-S2 with focus in "Gap 2" and the caret after "do"
- **WHEN** the student types "x", then removes it
- **THEN** after "x" the input reads "doxg", its mark and right answer are gone, and the same input element keeps focus with the caret after "x"
- **AND** after the removal the mark and right answer are back and focus and caret are still in that input

#### Scenario: web-student-content/R5-S18 A reload shows the marks, and a preview shows none
- **GIVEN** (Playwright against the real backend) a gap-fill item in a course whose content language is `ru`, answered wrongly in one gap, UI language `en`
- **WHEN** the student reloads the lesson, and the teacher opens the lesson preview and the student's results page
- **THEN** after the reload the inputs hold the stored texts and are marked as after the send, the right answer in a span with `lang="ru"`
- **AND** the preview shows no mark, right answer or result, and the results page shows the rows of R5-S2 and no mark on any control

#### Scenario: web-student-content/R5-S19 A type that does not mark in place keeps its result under the word
- **GIVEN** (a component test) answered items of a stub type whose `AnswerResult` draws a list and whose entry does not mark in place, and of gap fill, on one lesson page
- **WHEN** the page is shown
- **THEN** the stub item shows its list under the result word and its `View` is given no checked result, and the gap-fill item shows marks and no list

### Requirement: R6 The teacher's verdict and comment on the result

A correct or wrong result the teacher checked SHALL show a line under the result word saying so, with its date. A teacher's comment SHALL show at the end of the result block, with its date, whatever the result is. Both are plain text, never clipped, never repeat the result word, and are gone once a new send replaces the answer. The comment text is at most 50ch wide, so its lines hold about 80 characters at most.

#### Scenario: web-student-content/R6-S1 A checked result shows the verdict line under the word
- **GIVEN** (a component test, browser time zone UTC, UI language `en`) free-text answers entries with `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z", and with `result` `correct` and the same `checkedAt`
- **WHEN** the page is shown
- **THEN** under "Not correct" (and under "Correct") a paragraph reads "Checked by your teacher on December 21, 2026" at `--text-base`, weight regular, in `--color-text-muted`, starting at the horizontal position of the result word (the offset of web-student-content/R5-S9)
- **AND** the result word is shown once and the paragraph holds neither "Correct" nor "Not correct"

#### Scenario: web-student-content/R6-S2 A comment follows the rows in a box
- **GIVEN** a gap-fill entry of two gaps with `marks` `["correct", "wrong"]`, `checkedAt` null, `comment` "Check the second gap", `commentedAt` "2026-12-22T18:00:00Z", UI language `en`, time zone UTC, and in a second run the same comment on an item of a type that shows rows (a component test)
- **WHEN** the page is shown
- **THEN** the gap-fill block reads, in this order, the item result "Not correct" and then a box with the label "Comment from your teacher on December 22, 2026" and the text "Check the second gap", with no list "Result per gap" between them (the gaps carry the marks, R5-S2); in the second run the rows stand between the item result and the box
- **AND** the box has the `--color-surface-sunken` fill, `--radius`, padding `--space-group`, no border, no shadow and no side bar, the text is `--text-base` in `--color-text` and the label is muted, and no "Checked by your teacher" line is shown

#### Scenario: web-student-content/R6-S3 No verdict line without a teacher's check
- **GIVEN** entries (a unit test, one case per row): `result` `correct` with `checkedAt` null (auto-checked); `unchecked` with `checkedAt` "2026-12-21T09:30:00Z"; `wrong` with `checkedAt` ""; `wrong` with `checkedAt` 5 (not a string); `wrong` with `checkedAt` absent; `result` "other" with a `checkedAt`
- **WHEN** each is rendered
- **THEN** no case shows a "Checked by your teacher" line, the `unchecked` case reads "Waiting for the teacher" alone, the "other" case shows no result line (web-student-content/R5-S8) and nothing throws

#### Scenario: web-student-content/R6-S4 The comment shows for every result and when the item changed
- **GIVEN** entries with a comment "Well done" and `commentedAt` null, with `result` `unchecked`, `correct` (auto-checked, `checkedAt` null) and `wrong`, and a gap-fill entry with `itemChanged` true, `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z" and a comment, and an entry with an unknown `result` "other" and a comment
- **WHEN** the page is shown
- **THEN** each shows its box with the label "Comment from your teacher" (no date) and "Well done", the `unchecked` one under "Waiting for the teacher" and with no verdict line
- **AND** the changed item shows the note, the result line, the verdict line "Checked by your teacher on December 21, 2026" (the teacher checked the stored answer), no rows and no marks (web-student-content/R5-S5) and the comment box
- **AND** the "other" entry shows no result line and no verdict line, and shows the comment box

#### Scenario: web-student-content/R6-S5 A blank comment and a malformed date never break the result
- **GIVEN** entries with `comment` null, "", "   \n ", and 7 (not a string); entries with `checkedAt` "not a date" and `commentedAt` "31.31.2026" with a comment; the UI language `en`
- **WHEN** each is rendered
- **THEN** a missing, blank or non-string comment shows no box and no label
- **AND** `checkedAt` "not a date" on a `wrong` result shows the line "Checked by your teacher" without a date, and the comment with `commentedAt` "31.31.2026" shows the label "Comment from your teacher" without a date and the text
- **AND** nothing throws and the result word is shown as usual

#### Scenario: web-student-content/R6-S6 Dates are shown in the browser's time zone
- **GIVEN** `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z", the browser time zone Pacific/Auckland (Playwright `timezoneId`), UI language `en`, and a second run with time zone UTC
- **WHEN** the page is shown
- **THEN** the first run reads "Checked by your teacher on December 22, 2026" and "Comment from your teacher on December 22, 2026", the second the 21st
- **AND** neither shows a time of day

#### Scenario: web-student-content/R6-S7 A long comment is kept whole as text
- **GIVEN** a comment of 2000 characters with line breaks, an emoji, a 60-letter word without spaces, the text `<b>bold</b> **x** https://example.com`, at 360 CSS px
- **WHEN** the page is shown
- **THEN** the text is complete in the box with its line breaks, the long word breaks inside the box, the markup, the asterisks and the address appear as typed (no bold, no link, no new element, no tab stop), the box is no wider than the column, the page has no horizontal scroll, and no part is clipped or ended with an ellipsis
- **AND** the box has no `lang` attribute

#### Scenario: web-student-content/R6-S8 A new send removes the verdict and the comment
- **GIVEN** a free-text item shown with "Not correct", the verdict line and a comment, and the student sends a new answer, the PUT answered 200 and the re-read answer having `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null (backend answers R11, R13)
- **WHEN** the student presses "Send" and the answers are read again
- **THEN** during the request the old block stays with `aria-busy` as web-student-content/R4-S5 says, and after the re-read the block reads "Waiting for the teacher" alone, with no verdict line and no box
- **AND** when the PUT answers 200 but the re-read fails, the partial result line shows alone, with no stale verdict line and no box

#### Scenario: web-student-content/R6-S9 The student sees the teacher's verdict and comment from the real backend
- **GIVEN** (Playwright against the real backend) a student who answered a free-text item, and the teacher then sets the result `wrong` and the comment "See the second sentence" for that answer through the teacher's endpoints (answers R10, R12)
- **WHEN** the student opens the lesson
- **THEN** the item shows "Not correct", the line "Checked by your teacher on" and the date of the check, computed in the test with the same `Intl.DateTimeFormat` options (`dateStyle: 'long'`, UI language) in the browser's time zone, and the comment box with "See the second sentence" and its date
- **AND** after the student sends a new answer the block reads "Waiting for the teacher" with no verdict line and no box

#### Scenario: web-student-content/R6-S10 A long comment keeps a readable line length
- **GIVEN** (Playwright against the real backend, desktop 1280x800, UI language `en` in one run and `ru` in another) a free-text answer with the teacher's comment of several long sentences, about 900 characters in paragraphs
- **WHEN** the student opens the lesson
- **THEN** the comment text is no wider than `50ch` of its own font
- **AND** the box still spans the full text column as web-student-content/R7-S2 says, with the fill and padding of web-student-content/R6-S2
