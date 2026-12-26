## ADDED Requirements

### Requirement: R14 The student sees the earlier check
The student's lesson page and homework page SHALL show an answer's `previous` review (`answers` R22) last in the result block, after the current comment and before "Answer again", in a group titled "Earlier check by your teacher": the date of the answer it was about, the verdict and the comment, each only when there; nothing under the condition of web-course-students R14. It stays while the answer is edited, sent or locked, and goes when the answer is removed.

#### Scenario: web-student-content/R14-S1 After a resubmit the earlier check shows without a reload
- **GIVEN** (Vitest, browser time zone UTC, UI language `en`) a free-text item shown with "Not correct" and the teacher's comment "Say it slowly", a `PUT` answered 200, and the re-read answering `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the student changes the text and presses "Send"
- **THEN** with no reload the block reads "Waiting for the teacher" and then a group named "Earlier check by your teacher" with "For the answer sent December 20, 2026", "Not correct" with its icon, "Checked on December 21, 2026", "Comment from December 22, 2026" and "Say it slowly"
- **AND** "Answer again" stands after the block

#### Scenario: web-student-content/R14-S2 A verdict only, a comment only, and nothing
- **GIVEN** (Vitest) stored answers whose `previous` has only a verdict, only a comment (`result` and `checkedAt` null), is null, is a string, and is `{result: "other", comment: "  "}`
- **WHEN** the lesson page is shown
- **THEN** the first group has no comment label and the second no verdict word, icon or "Checked on"
- **AND** the other three show their result block as before, with no group and no error

#### Scenario: web-student-content/R14-S3 The earlier check stands beside a new verdict and comment
- **GIVEN** (Vitest) a stored answer with `result` `correct`, a `checkedAt`, `comment` "Much better" and a `commentedAt`, and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the lesson page is shown
- **THEN** the block reads, in DOM order, "Correct", the current verdict line, the comment box with "Much better" and then the group with "Not correct" and "Say it slowly"; "Answer again" follows the block

#### Scenario: web-student-content/R14-S4 The block stays while the answer is edited, sent, changed or locked
- **GIVEN** (Vitest) stored answers with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`: one whose text the student then changes without sending, one whose `PUT` is held, one with `itemChanged` true, one with `locked` true
- **WHEN** each is shown
- **THEN** the group is shown in all four: with the typed change below "Result of your previous answer" and keeping its own "For the answer sent" line, with the held send inside the `aria-busy` block, and with the changed item and the locked item unchanged

#### Scenario: web-student-content/R14-S5 The homework page
- **GIVEN** (Vitest) a `returned` homework with a `redo` item checked `wrong` with a comment and `previous` null, and an answered item of a closed lesson with `previous` set; in a second run a `completed` homework with an answer with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, and in the first run a `PUT` answered 200 whose re-read gives the `redo` item `previous` with that verdict and comment
- **WHEN** the student saves the `redo` item, and opens the `completed` homework
- **THEN** after the save the `redo` item reads "Waiting for the teacher" and its group "Earlier check by your teacher" with no reload, and before it the item had no group; the item of the closed lesson, which has no frame, shows none
- **AND** the `completed` homework shows the group

#### Scenario: web-student-content/R14-S6 A failed re-read shows no earlier check until a retry succeeds
- **GIVEN** (Vitest) an answer with a current review, a `PUT` answered 200, the re-read failing with 500 and then answering with `previous` set
- **WHEN** the student sends, and then presses "Try again"
- **THEN** first the partial result shows with no group, and after the successful retry the group is shown

#### Scenario: web-student-content/R14-S7 Removing the answer removes the earlier check
- **GIVEN** (Vitest) an answered item with `previous` set, and the `DELETE` answering 204
- **WHEN** the student confirms "Answer again"
- **THEN** the result block and the group are gone, with no re-read

#### Scenario: web-student-content/R14-S8 The whole flow against the real backend
- **GIVEN** (Playwright) a student who answered a free-text item of a lesson that is also in a `new` homework, and the teacher then sets `wrong` and the comment "See the second sentence"
- **WHEN** the student sends a new answer on the lesson page, and the teacher opens the results page and the homework review page
- **THEN** the student sees "Waiting for the teacher" and the earlier check with that verdict and comment without a reload, and also after a reload and on the homework page
- **AND** both teacher pages show the group "Earlier check" with the same verdict and comment

### Requirement: R15 The earlier check in Russian, on phones and by keyboard
On the four pages of web-course-students R14 and web-student-content R14 the earlier check SHALL be plain text, never clipped, with long dates in the browser's time zone and the UI language, an unreadable date left out. It SHALL add no interactive element, tab stop, heading or announcement, SHALL be a group named by its title, SHALL read in Russian with the UI language `ru` and SHALL fit 360 and 320 CSS px and 200% zoom.

#### Scenario: web-student-content/R15-S1 It reads in Russian on all four pages
- **GIVEN** (Vitest) the UI language `ru`, the browser time zone UTC, an entry with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}` on the results page, the homework review page, the student's lesson page and homework page, and a second entry whose dates are not dates
- **WHEN** each page is shown
- **THEN** the teacher pages title the group «Прежняя проверка» and the student pages «Прежняя проверка учителя», with «К ответу, отправленному 20 декабря 2026 г.» (U+00A0 after «К»), «Неверно», «Проверено: 21 декабря 2026 г.» and «Комментарий от 22 декабря 2026 г.»
- **AND** the second entry reads «Комментарий», with no sent line and no «Проверено», and no text of the group is English except the teacher's own

#### Scenario: web-student-content/R15-S2 Dates follow the browser's time zone
- **GIVEN** (Vitest) `answerSubmittedAt`, `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z", the UI language `en` and the time zone `Pacific/Auckland` (`vi.stubEnv('TZ', ...)`)
- **WHEN** the block is rendered
- **THEN** each of the three dates reads "December 22, 2026", the long date of that instant in the browser's time zone and UI language, with no time of day

#### Scenario: web-student-content/R15-S3 A long comment is kept whole as plain text
- **GIVEN** (Vitest) an earlier comment of 2000 characters with line breaks, an emoji, a 60-letter word and `<b>bold</b> **x** https://example.com`
- **WHEN** the block is rendered on a teacher page and on a student page
- **THEN** the element holds the text exactly as sent, with no element made of it, no link and no `lang` attribute

#### Scenario: web-student-content/R15-S4 No control, tab stop or announcement, and a named group
- **GIVEN** (Vitest) a student's lesson page and a teacher's results page with an earlier check, and a send on the lesson page
- **WHEN** the accessibility tree is read and the send finishes
- **THEN** the block is a `group` whose accessible name is its title, it holds no link, button, field, heading, `tabindex` or live region, its icon is `aria-hidden`, and the Tab order of each page is that of the same page without it
- **AND** the live region announces only the result word, and the teacher's status line only what it did before

#### Scenario: web-student-content/R15-S5 Phones and zoom
- **GIVEN** (Playwright) at 360 and 320 CSS px and at 200% zoom, in `en` and `ru`, the four pages with an earlier check beside a current review, its comment of 2000 characters with a 60-letter word
- **WHEN** each page is shown
- **THEN** the text wraps and is complete with its line breaks, the comment is at most 50ch wide, the page has no horizontal scroll, and the last control or answer is not hidden by the fixed tab bar

## MODIFIED Requirements

### Requirement: R5 The result view shows the marks and the right answers

An answered item SHALL show its current result once as an icon and a word, the R14 earlier check aside. Gap fill, and types whose result requirement says so, mark each unit in place; other types and the teacher's page draw `AnswerResult` rows. Null or misaligned `marks`, or `itemChanged` (with a note), give neither. A result mark, unlike the error mark of R4, shows only while its unit holds the checked value with no error, and never on a partial result. An edit adds a "previous answer" line.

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

A correct or wrong result the teacher checked SHALL show a line under the result word saying so, with its date. A teacher's comment SHALL show after the rows in the result block, with its date, whatever the result is. Both are plain text, never clipped, never repeat the result word, and are about the current review only. A new send removes them; the old review is then the earlier check (R14). The comment text is at most 50ch wide (about 80 characters a line).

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
- **GIVEN** (Vitest) a free-text item shown with "Not correct", the verdict line and a comment, and the student sends a new answer, the PUT answered 200 and the re-read answer having `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` holding that verdict and comment (backend answers R13, R21, R22), and in a second run `previous` null
- **WHEN** the student presses "Send" and the answers are read again
- **THEN** during the request the old block stays with `aria-busy` as web-student-content/R4-S5 says, and after the re-read the block reads "Waiting for the teacher" with no current verdict line and no comment box, followed by the earlier check of R14 with the old verdict and comment; in the second run it reads "Waiting for the teacher" alone
- **AND** when the PUT answers 200 but the re-read fails, the partial result line shows alone, with no stale verdict line, no box and no earlier check

#### Scenario: web-student-content/R6-S9 The student sees the teacher's verdict and comment from the real backend
- **GIVEN** (Playwright against the real backend) a student who answered a free-text item, and the teacher then sets the result `wrong` and the comment "See the second sentence" for that answer through the teacher's endpoints (answers R10, R12)
- **WHEN** the student opens the lesson
- **THEN** the item shows "Not correct", the line "Checked by your teacher on" and the date of the check, computed in the test with the same `Intl.DateTimeFormat` options (`dateStyle: 'long'`, UI language) in the browser's time zone, and the comment box with "See the second sentence" and its date
- **AND** after the student sends a new answer the block reads "Waiting for the teacher" with no current verdict line and no comment box, and the earlier check of R14 shows "Not correct", "Checked on" with that date and the comment "See the second sentence"

#### Scenario: web-student-content/R6-S10 A long comment keeps a readable line length
- **GIVEN** (Playwright against the real backend, desktop 1280x800, UI language `en` in one run and `ru` in another) a free-text answer with the teacher's comment of several long sentences, about 900 characters in paragraphs
- **WHEN** the student opens the lesson
- **THEN** the comment text is no wider than `50ch` of its own font
- **AND** the box still spans the full text column as web-student-content/R7-S2 says, with the fill and padding of web-student-content/R6-S2

### Requirement: R8 A student starts one item again, and an item in sent homework is read-only

An answered item that is not locked SHALL have a muted "Answer again" button after its result block. It opens a confirmation dialog; confirming sends `DELETE .../items/<itemId>/answer`, and the item can be answered again. An answers entry with `locked` true, or a 409 `HOMEWORK_LOCKED` on a send or a restart, SHALL make the item read-only, with no submit button and no "Answer again", and the line "This item is in homework you sent". A failed request shows its error in the dialog.

#### Scenario: web-student-content/R8-S1 "Answer again" stands after the result block of an answered item that is not locked
- **GIVEN** a lesson with a titled gap-fill item "Colours" answered with a stored `wrong` result, a gap-fill item with no title answered with a stored `wrong` result, a gap-fill item with no stored answer, a theory item, and a gap-fill item whose entry has `locked` true; at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** "Colours" and the untitled item each have one muted word button "Answer again" (Russian «Ответить заново») inside the form, after the result block and `--space-group` below it, start-aligned at its natural width at both widths, with no icon; "Check" stays the only primary button of the item (R4-S1) and its width and place are unchanged
- **AND** the accessible name of the button of "Colours" is "Answer again: Colours" (Russian «Ответить заново: Colours») and that of the untitled item is "Answer again"
- **AND** the item with no stored answer, the theory item and the locked item have no such button, and nor has an item while its send or its answers read is in flight, or while the frames are held (R4-S14)
- **AND** in a run where a send answered 400 `answer` (R4-S11) and the student presses "Reload" with the answers read held, the button is not shown while the read is in flight, and a restart dialog opened before the remount and confirmed during the read reports nothing to the new frame (the lesson button and the item stay in step)
- **AND** an item answered right (R4-S21) has "Answer again" after its result block and no primary button

#### Scenario: web-student-content/R8-S2 The dialog names what is removed, and Cancel changes nothing
- **GIVEN** the answered item "Colours" of R8-S1 with its result shown, in `en`
- **WHEN** the student presses "Answer again", and then presses "Cancel", in a second run presses Escape, and in a third run presses the head close button
- **THEN** a modal dialog titled "Answer this item again?" opens with the text "Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again." followed by a second paragraph "Any earlier check by your teacher will be removed too.", a head close button, a secondary "Cancel" (Russian «Отмена») with the first focus, and after it a danger "Answer again"; no request is sent
- **AND** in each of the three runs the dialog closes, focus returns to the "Answer again" button, the typed answer and the result block are as they were, and no request is sent

#### Scenario: web-student-content/R8-S3 While the delete runs the dialog stays open
- **GIVEN** the dialog of R8-S2 open and the `DELETE` held
- **WHEN** the student presses the danger "Answer again", then presses Escape (twice in Chrome), then presses the head close button and "Cancel"
- **THEN** the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, and the dialog stays open and modal after every Escape, the second included
- **AND** exactly one `DELETE .../items/<itemId>/answer` is sent, with the CSRF header and no body

#### Scenario: web-student-content/R8-S4 A 204 gives the item back unanswered and leaves the rest of the page as it is
- **GIVEN** the dialog of R8-S2 open, the item "Colours" with a stored answer, a result block, marks and right answers, a second answered item with a typed, unsent change, and the `DELETE` answering 204
- **WHEN** the student confirms
- **THEN** the dialog closes, the inputs of "Colours" are empty and editable, its result block and "Answer again" are gone, "Check" is enabled, and focus is on its "Check"
- **AND** in a second run "Colours" was answered right and had no button (R4-S21): after the 204 "Check" is shown again and has focus
- **AND** the live region of "Colours" reads "Answer removed. You can answer again." (Russian «Ответ удалён. Вы можете ответить снова.»), written after being cleared
- **AND** no `GET` of the lesson or of the answers is sent, and the second item keeps its typed text and its result; sending "Colours" now sends a `PUT` as R4-S4 says

#### Scenario: web-student-content/R8-S5 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 500, and in a second run failing at the network
- **WHEN** the student confirms
- **THEN** in each run the dialog stays open and shows a danger message "The answer could not be removed. Try again." (Russian «Не удалось удалить ответ. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, the danger button is idle again with its label "Answer again" and focus is on it, and "Cancel" and the head close button are enabled
- **AND** the item behind the dialog is unchanged, and a second press on the danger button clears the message and sends the request again; its 204 ends as R8-S4 says

#### Scenario: web-student-content/R8-S6 A 404 on the delete is read again to tell a closed lesson from a lost item
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second (the item is gone or no longer answerable, and the lesson is there) and a server error or a network failure in the third
- **WHEN** the student confirms
- **THEN** in the first run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1
- **AND** in the second run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), the page shows them with the item as the re-read says (or without it), and focus is on the h1; the student is never left in a dialog whose retry cannot succeed
- **AND** in the third run the dialog stays open with the message of R8-S5 (a failed re-read is not read as a closed lesson)

#### Scenario: web-student-content/R8-S7 A 409 on the delete locks the item
- **GIVEN** the dialog of R8-S2 open for an item whose homework has just been sent from another tab, and the `DELETE` answering 409 `HOMEWORK_LOCKED`
- **WHEN** the student confirms
- **THEN** the dialog closes and the item shows the locked state of R8-S8 with its stored answer and result block as they were, and focus is on the line of that state (R8-S9)
- **AND** the lesson page shows no banner and no other message, and no `GET` is sent

#### Scenario: web-student-content/R8-S8 A locked item is read-only with one line
- **GIVEN** `GET .../answers` holding an entry with `locked` true for a gap-fill item with the result `wrong` and its marks, an entry with `locked` false, an entry without a `locked` property, and a gap-fill item of the same homework with no entry; in `en`, and in a second run in `ru`
- **WHEN** the page is shown
- **THEN** the locked item shows its `View` with every input natively disabled (`--opacity-disabled`) and holding the stored answer, and no "Check" and no "Answer again"; in the place of the send row it shows the neutral status line "This item is in homework you sent" (Russian «Этот элемент входит в отправленное домашнее задание», with U+00A0 after «в») with the info icon, `role="status"`, `--space-block` below the `View`, and its result block `--space-block` below the line
- **AND** the entries with `locked` false and without the property show the normal frame of R4 and "Answer again", and the item with no entry shows the normal frame with "Check", as an unanswered item does
- **AND** the locked item has no tab stop, and when the answers read failed the frames are held as R4-S14 says, with no line

#### Scenario: web-student-content/R8-S9 A 409 on a send switches the item to the locked state
- **GIVEN** a gap-fill item with no stored answer in sent homework, with an answer typed, and a `PUT` answering 409 `HOMEWORK_LOCKED`; in a second run an answered item that was not locked when the page loaded, with its answer changed
- **WHEN** the student presses "Check"
- **THEN** the item shows the locked state of R8-S8 at once: the `View` is disabled and holds the typed text, "Check" and "Answer again" are gone, the line "This item is in homework you sent" is shown, and the second run's result block stays; no banner is shown and no `GET` is sent
- **AND** focus moves to the line (a focusable wrapper that is not a tab stop), never to `<body>`, and no second send is possible, as the item has no "Check"
- **AND** a re-read after a 200, or the "Try again" re-read of R4-S9, that returns the entry with `locked` true is treated like the 409: the locked line is shown and focus goes to its wrapper, never to `<body>`
- **AND** the item frame reports its change to the page at once, so that a stored answer the frame has sent or has locked is counted as the lesson button of R9-S1 needs; the page does no read of its own and the frame reports the change

### Requirement: R9 A student starts the lesson again, in Russian, on phones and by keyboard

The lesson page SHALL have a muted "Start the lesson again" button after its last part while at least one stored answer is not locked. It opens a confirmation dialog; confirming sends `DELETE .../lessons/<lessonId>/answers`, then reads the lesson and the answers again; answers of locked items stay. Both restarts (R8, R9) SHALL read in Russian, fit 360 CSS px and work by keyboard. A failed request shows its error in the dialog.

#### Scenario: web-student-content/R9-S1 The lesson button shows only when there is an answer that can be removed
- **GIVEN** a lesson with two answered items, in runs: (a) both unlocked, (b) one unlocked and one locked, (c) both locked, (d) no stored answer, (e) the answers read failed, (f) as (a) after the student removed the first answer by R8-S4 and then the second, (g) as (d) after the student sent one answer (200) and then removed it by R8-S4, and (h) as (b) after a 409 on a send or on a restart locked the unlocked item; at 1280 CSS px and in a second run of (a) at 360 CSS px
- **WHEN** the page is shown
- **THEN** in (a) and (b) one muted word button "Start the lesson again" (Russian «Начать урок заново») stands after the last part, `--space-section` below it, start-aligned at its natural width, with no icon and no other button of the page changed
- **AND** in (c), (d) and (e) the button is not rendered, and in (f) it is there after the first removal and gone after the second, in (g) it is absent at first, there once the answer is sent and gone after the removal, and in (h) it is there at first and gone after the 409, each with no reload
- **AND** an empty lesson (R3-S2) shows no such button

#### Scenario: web-student-content/R9-S2 The dialog says what is kept, and Cancel changes nothing
- **GIVEN** the lesson of R9-S1 (b), in `en`
- **WHEN** the student presses "Start the lesson again", and then presses "Cancel", in a second run Escape, and in a third run the head close button
- **THEN** a modal dialog titled "Start the lesson again?" opens with the text "All your answers in this lesson, the teacher's checks and comments will be removed. Answers of items in homework you sent are kept. This cannot be undone." followed by a second paragraph "Any earlier check of a removed answer will be removed too.", a head close button, a secondary "Cancel" with the first focus, and after it a danger "Start the lesson again"
- **AND** in each run the dialog closes, focus returns to the lesson button and nothing has changed and no request is sent

#### Scenario: web-student-content/R9-S3 A 204 reads the lesson and the answers again
- **GIVEN** the lesson of R9-S1 (b) with an unlocked answered item, a locked answered item, an unanswered item with a typed, unsent text, the dialog open and the `DELETE` held, then answering 204
- **WHEN** the student confirms, and the lesson and answers reads that follow answer
- **THEN** while held the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"`, natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, the dialog stays open after Escape (twice in Chrome), and exactly one `DELETE .../lessons/<lessonId>/answers` is sent
- **AND** after the 204 the dialog closes, one `GET` of the lesson and one of the answers are sent, the frames are shown again from them: the unlocked item is empty and answerable with its "Answer again" and result gone, the locked item keeps its answer, result block and line, and the typed, unsent text is gone
- **AND** the lesson button is gone when no unlocked answer is left (R9-S1), focus is on the h1, and a page-level status region, always rendered, reads "Your answers are removed." (Russian «Ваши ответы удалены.»)
- **AND** a re-read that fails shows the failure state of R3-S10, with focus on its "Try again"

#### Scenario: web-student-content/R9-S4 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R9-S2 open, the `DELETE` answering 500, in a second run failing at the network, in a third run answering 404 while the lesson read answers 200, in a fourth run answering 404 while the lesson read answers 404, and in a fifth run answering 404 while the lesson read fails with a server error
- **WHEN** the student confirms
- **THEN** in the first, second and fifth runs the dialog stays open and shows the danger message "The answers could not be removed. Try again." (Russian «Не удалось удалить ответы. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, and focus is on the danger button, which is idle again with its label; nothing behind the dialog has changed, and a second press sends the request again
- **AND** in the third run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), and focus is on the h1
- **AND** in the fourth run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R9-S5 Both restarts read in Russian
- **GIVEN** the UI language `ru`, the lesson of R9-S1 (a) with "Colours" titled, and the `DELETE` answering 500 in a second run
- **WHEN** the student opens and confirms the item restart, and then the lesson restart
- **THEN** the buttons read «Ответить заново» (name «Ответить заново: Colours») and «Начать урок заново»; the item dialog reads «Ответить на этот элемент заново?», «Ваш ответ, проверка учителя и комментарий будут удалены. Это нельзя отменить. После этого вы сможете ответить на элемент снова.» with the second paragraph «Прежняя проверка учителя, если она есть, тоже будет удалена.», «Отмена» and «Ответить заново»; the lesson dialog reads «Начать урок заново?», «Все ваши ответы в этом уроке, проверки и комментарии учителя будут удалены. Ответы на элементы из отправленного домашнего задания сохранятся. Это нельзя отменить.» with the second paragraph «Прежняя проверка удаляемого ответа, если она есть, тоже будет удалена.», «Отмена» and «Начать урок заново», each with U+00A0 after «и», «в», «на» and «из»; the busy label reads «Удаление…»
- **AND** the messages read «Ответ удалён. Вы можете ответить снова.», «Ваши ответы удалены.», «Не удалось удалить ответ. Попробуйте ещё раз.» and «Не удалось удалить ответы. Попробуйте ещё раз.», and no text of the restarts is English

#### Scenario: web-student-content/R9-S6 Both restarts fit a phone in both languages
- **GIVEN** the lesson of R9-S1 (a) with an item title of 100 characters and a result, in `en` and in `ru`, at 360 CSS px and 320 CSS px, with the tab bar below
- **WHEN** the page is shown, each dialog is opened, and the dialog error of R8-S5 and R9-S4 is shown
- **THEN** each dialog fits the screen with its text and error wrapping and not clipped, its buttons stacked, "Cancel" first and the danger button after it, `--space-button-gap` apart and not touching the text, and the page has no horizontal scroll
- **AND** "Answer again" and "Start the lesson again" are not hidden by the tab bar when focused (WCAG 2.4.11), the item button wraps its name rather than overflow, and the locked line of R8-S8 wraps in `ru`

#### Scenario: web-student-content/R9-S7 Both restarts work by keyboard
- **GIVEN** the lesson of R9-S1 (a) with a result shown for one gap-fill item, in `en`
- **WHEN** the student tabs through the page, presses Enter on "Answer again", tabs inside the dialog, presses Escape, opens it again and confirms, and later opens the lesson dialog and presses Escape twice with a request held
- **THEN** the order on the page is the back link (wide only), then for the answered item its inputs, its "Send" and its "Answer again", then the next items, and last "Start the lesson again"; no result row, message, live region or locked line is a tab stop
- **AND** in a dialog Tab goes from the head close button to "Cancel" to the danger button and back, focus cannot leave the dialog, and Escape on an idle dialog closes it and returns focus to the button that opened it
- **AND** a failure leaves focus on the danger button, a success of the item restart puts it on that item's "Send" (R8-S4) and a success of the lesson restart on the h1 (R9-S3), never on `<body>`, and a second Escape while the request is held keeps the dialog open
