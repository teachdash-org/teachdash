## MODIFIED Requirements

### Requirement: R6 The result of each answered item

The results page SHALL list the answered items flat, in the order the answers endpoint returns them, each as an `h2` (the snapshot title, else the type's catalogue name), the result line and, when the type's registry entry has an `AnswerResult`, that component over the entry's `project` of the snapshot payload with `answer`, `marks`, `acceptedAnswers` and the content language. An unknown type, an entry without `AnswerResult` or a failing one leaves the heading and the result line.

#### Scenario: web-course-students/R6-S1 A wrong and a correct gap-fill item
- **GIVEN** (Playwright against the real backend) the course "English B1" (instruction and target language `en`), the lesson "Greetings" with the gap-fill items "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) and "Dogs" (one gap ("dog")), answered by "Anna Smith" with ["kitty", "dog"] and ["dog"], UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** the item "Cats" is an `h2` "Cats" followed by the result line "Not correct" with its icon and the list "Result per gap" with the row "Gap 1" with the sent answer "kitty" and the hidden word "Correct", and the row "Gap 2" with "dog", the hidden word "Not correct" and the line "Right answer:" followed by the accepted answers of that gap; the sentence around the gaps is not shown
- **AND** the item "Dogs" is an `h2` "Dogs" followed by the result line "Correct" and one row "Gap 1" with "dog" and no "Right answer:" line
- **AND** each result line has an icon and a word (never colour alone) in the text colour of its tone, and the list of items has no form, no input and no button

#### Scenario: web-course-students/R6-S2 A type with no `AnswerResult` shows the heading and the result line only
- **GIVEN** (Playwright with `page.route` answering the answers request) an item of the type `video` (a registered type whose entry has no `AnswerResult`, never answerable) titled "Describe your room" with the result `unchecked`, next to a gap-fill item, and a Vitest test with a stub registry holding an entry with no `AnswerResult` and an item of the type `photo-answer` that the stub registry has no entry for
- **WHEN** the teacher opens the results page, and in the Vitest test the stub entry's item is rendered
- **THEN** the `video` item is an `h2` "Describe your room" followed by the result line "Waiting for the teacher" and nothing else: no answer text, no "cannot be shown" line, no control
- **AND** the item of the stub entry and the `photo-answer` item the stub registry has no entry for show the same: the heading and the result line, with no extra element
- **AND** the neighbouring gap-fill item is shown as in R6-S1

#### Scenario: web-course-students/R6-S3 The list is flat, in the backend's order, with answered items only
- **GIVEN** (Playwright against the real backend) the lesson "Greetings" with the part "Warm-up" holding the items "A" (answered), "B" (not answered) and the part "Practice" holding the items "C" and "D" (both answered)
- **WHEN** the teacher opens the results page
- **THEN** the page shows the `h2` headings "A", "C" and "D" in this order, no heading for "B", and no part title "Warm-up" or "Practice" anywhere on the page
- **AND** the headings of the page are the `h1` and these `h2` only, with no level skipped

#### Scenario: web-course-students/R6-S4 An item with no title takes the type's catalogue name
- **GIVEN** (Playwright with `page.route` answering the answers request) entries whose `item.title` is `null` or an empty string and whose `item.type` is `video` (a registered type with no `AnswerResult`), another with an empty title and the code `free-text` and the answer "A text", and another with the title `null` and the code `x-unknown` that is in no catalogue, UI language `en`, and a second run with `ru`; and a Vitest test with a stub registry that has no `photo-answer` entry and an item of that type with an empty title (a catalogue code with no registry entry), in `en` and in `ru`
- **WHEN** the teacher opens the results page, and in the Vitest test the untitled `photo-answer` item is rendered
- **THEN** the headings read "Video", "Written answer" and "Other item", the first and the third followed by their result line only and "Written answer" followed by its result line, the label "Sent answer" and the box holding "A text", and in `ru` «Видео», «Письменный ответ» and «Другой элемент» (the label «Отправленный ответ»); the Vitest case shows the heading "Photo answer" («Ответ фотографией») followed by the result line only
- **AND** a title that is not empty is shown as it is, and no heading is empty

#### Scenario: web-course-students/R6-S5 The item is shown as it was answered
- **GIVEN** (Playwright against the real backend) "Anna Smith" has answered the gap-fill item "Cats" (gaps ("cat", "kitty")) and the teacher then edits the item to the title "Dogs" and the gap ("dog")
- **WHEN** the teacher opens the results page
- **THEN** the heading reads "Cats", the rows and the right answers are those of the answered item ("cat", "kitty"), and nothing says that the item has changed
- **AND** the result line is the result of the answer as it was marked

#### Scenario: web-course-students/R6-S6 The comment and the other fields of the entry are not shown
- **GIVEN** (Playwright with `page.route` answering the answers request) an entry with `comment` "Check the spelling", `commentedAt`, `checkedAt`, `itemChanged` true and a `previous` answer set, UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** none of those values is shown, and the list of items has no control to comment or to set a verdict
- **AND** the heading, the result line and the `AnswerResult` rows are those of R6-S1

#### Scenario: web-course-students/R6-S7 A failing item leaves its heading and result line
- **GIVEN** (Vitest tests with a stub registry in `ItemTypesContext`, and Playwright with `page.route` for the data cases) a stub entry whose `project` throws, one whose `AnswerResult` throws, and gap-fill entries with `marks` null, with `marks` of another length than the gaps, and with an `answer` that is not a list of strings
- **WHEN** the results page is rendered with these entries between two normal items
- **THEN** in every case the item keeps its `h2` and its result line, shows no error text and no alert, and in the throwing and the malformed-data cases no list "Result per gap" is shown for it, and the two normal items are shown as in R6-S1
- **AND** nothing is thrown out of the page and the page's `h1`, back link and other items are unchanged

#### Scenario: web-course-students/R6-S8 The content language comes from the course
- **GIVEN** (Playwright against the real backend, and `page.route` for the failing course read) the course "Литература 9 класс" (instruction language `ru`, no target language) with a gap-fill item answered with Cyrillic words, the UI language `en`, in one run; the course "English B1" (target language `en`) with the UI language `ru` in a second run; and in a third run the course read answers 500 and in a fourth 404
- **WHEN** the teacher opens the results page
- **THEN** in the first run the sent answers and the right answers carry `lang="ru"` and in the second `lang="en"` (the target language, else the instruction language), while the page's own text stays in the UI language
- **AND** in the third run the items are shown with the UI language as the content language and no `lang` attribute of their own, with no error or alert shown for the course
- **AND** in the fourth run (the answers request answers 200 with items) the page shows the not-found state of R5-S7 and none of the items, as in its fifth run

#### Scenario: web-course-students/R6-S9 The results read in Russian
- **GIVEN** (Playwright against the real backend) the UI language `ru`, the course «Литература 9 класс» (instruction language `ru`) and the student «Анна Иванова» with the gap-fill item «Лес» (gaps («ёлка») and («ёж»)) answered with ["ёлка", "уж"], and the free-text item «Опишите комнату» answered with «Зелёная дверь»
- **WHEN** the teacher opens the results page
- **THEN** the `h2` «Лес» is followed by the result «Неверно», the list named «Результат по пропускам» with the rows «Пропуск 1» and «Пропуск 2» and, for the wrong gap, «Правильный ответ:» with «ёж», and the free-text item shows «Опишите комнату», the result «Ждёт проверки учителем», the label «Отправленный ответ» and the box with «Зелёная дверь»
- **AND** no text on the page is English

#### Scenario: web-course-students/R6-S10 Many gaps and long answers fit a phone
- **GIVEN** (Playwright against the real backend) at 360 CSS px, in `en` and in `ru`, a gap-fill item whose title is 60 letters without spaces with 25 gaps all answered wrongly with answers of 40 letters without spaces
- **WHEN** the teacher opens the results page
- **THEN** the heading, the sent answers and the right answers wrap and are never truncated, the page has no horizontal scroll, and the last row is not hidden by the fixed tab bar
