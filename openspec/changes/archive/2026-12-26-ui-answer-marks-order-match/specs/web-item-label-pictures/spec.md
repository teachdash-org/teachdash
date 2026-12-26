# Spec Delta

## MODIFIED Requirements

### Requirement: R7 A stored answer is shown in the view and its result is shown by rows

After a send and after a reload the item SHALL show its stored labels in the `View`, found by text in the pool whatever its order, and under "Check" its result: the item result once, then `AnswerResult`, one row per picture with the mark, "Picture n", a thumbnail, "Your label: <text>" ("No label" if none) and "Right answer: <label>" for a wrong one. It renders nothing when `answer`, `marks` or `acceptedAnswers` do not line up. A changed item shows no rows (web-student-content R5).

#### Scenario: web-item-label-pictures/R7-S1 A correct result has a row for every picture
- **GIVEN** a "pick" item of three pictures labelled "cat", "dog" and "Fox" (the second with the alt text "A small dog"), answered `["cat", "dog", "Fox"]` with the result `correct`, `marks` `["correct", "correct", "correct"]` and `acceptedAnswers` `[["cat"], ["dog"], ["Fox"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** under the item result "Correct" (Russian «Верно») an ordered list named "Result per picture" (Russian «Результат по картинкам») has three rows in the picture order, each with the `right` icon at `--icon-size-small` (`aria-hidden`), the visually hidden word "Correct", "Picture n" (Russian «Картинка n») in weight 600, a thumbnail of that picture and the line "Your label: cat" (Russian «Ваша подпись: cat»), the stored text in a span with the content language as `lang`
- **AND** a correct row has no "Right answer" line, the item result word is the only visible result word, no row is a tab stop, the item has no "Check" button and "Answer again" is the only control after the rows (web-student-content R4-S21 and R8-S1), and each thumbnail is the picture's `url` named by its alt text or "Picture n" (the second by "A small dog"), never by its label

#### Scenario: web-item-label-pictures/R7-S2 A wrong result marks each picture and gives the right label under a wrong one
- **GIVEN** the item of R7-S1 answered `["cat", null, "bird"]` (a stored `null`, which only another API client can leave: the client's `check` never sends one) with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["cat"], ["dog"], ["Fox"]]`, and in a second run a "type" item answered `["  CAT ", "zebra", ""]` with `marks` `["correct", "wrong", "wrong"]`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** under the item result "Not correct" («Неверно») the first row has the `right` icon and "Your label: cat", the second row the `wrong` icon, the hidden word "Not correct", "No label" (Russian «Без подписи», muted) and the muted line "Right answer: dog" (Russian «Правильный ответ: dog»), and the third row the `wrong` icon, "Your label: bird" and "Right answer: Fox"
- **AND** in the second run the first row reads the text as stored (the DOM text keeps its spaces) and has no right-answer line, the second "Your label: zebra" with "Right answer: dog", and the third "No label" with "Right answer: Fox"
- **AND** the stored text and the right label are in spans with the content `lang`, never clipped or ended with an ellipsis, and in a further run whose labels are `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` the rows show them as literal text nodes, with no `b`, `strong`, `a` or formula element
- **AND** the strings are the keys `items.labelPictures.result.perPicture`, `.yourLabel`, `.noLabel` and `.rightAnswer`, not the keys of the other types

#### Scenario: web-item-label-pictures/R7-S3 Rows that do not line up are not drawn
- **GIVEN** the `AnswerResult` of `label-pictures` over content with three pictures (a unit test, one case per row): `marks` null; `marks` of two elements; `acceptedAnswers` of four arrays; `answer` of two elements; `marks` not an array; `marks` `["correct", 5, "wrong"]`; `acceptedAnswers` `[["a"], "b", ["c"]]`; `answer` null; all of them null
- **WHEN** it is rendered for each case
- **THEN** it renders nothing and never throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` of three marks, `acceptedAnswers` of three arrays and `answer` of three elements it renders the rows of R7-S1, and an `answer` element that is `null`, blank or not a string shows "No label", with "Right answer: ..." under it when its mark is wrong

#### Scenario: web-item-label-pictures/R7-S4 The thumbnail keeps the picture's frame and a failed picture still reads
- **GIVEN** the `AnswerResult` of R7-S1 with one picture's request held and another's failing (a component test), and Playwright against the real backend with the files of three pictures
- **WHEN** the result is shown, and the held request then succeeds
- **THEN** each thumbnail stands in the 4:3 frame of the picture view, uncropped, `--thumbnail-width` wide (`width: var(--thumbnail-width); max-width: 100%`), with the muted picture icon until loaded, then the image with `loading="lazy"`, and no change of the frame's size
- **AND** the failed frame shows the icon and "The picture could not be loaded." (the text `items.labelPictures.view.loadFailed`), and its row still reads with its mark, "Picture n" and the lines
- **AND** the thumbnail is its own line under "Picture n", `--thumbnail-width` wide whatever the text length and never wider than the column at 360 CSS px, and every line of a row, the thumbnail included, starts at the x of the word of the item result line (web-student-content R5-S9), asserted by bounding boxes at desktop and at 360 CSS px, with the same line order ("Picture n", thumbnail, "Your label", "Right answer") at both
- **AND** a row with a one-word label ("Your label: cat") and a right answer has a thumbnail whose bounding-box width equals `--thumbnail-width` at desktop and stays inside the column at 360 CSS px
- **AND** a row without `media` (the rows of another type, such as a `ResultRows` case and the matching rows of the teacher's results page) has the same DOM and classes as before and no containment: the `ResultRows` unit test asserts it and, in the browser test, a computed-style check of an existing type's result rows on the teacher's results page, which still shows them, finds no `container-type`

#### Scenario: web-item-label-pictures/R7-S5 A reload shows the stored labels in every mode and the result, against the real backend
- **GIVEN** a lesson with a "type", a "pick" and a "drag" item of three pictures labelled "cat", "dog" and "Fox" (the last two with the extra label "bird"), a fourth item never answered, and a student who has answered the first three with `["cat", "dog", "bird"]` and the like, so that each result is `wrong` (Playwright, `desktop-chromium`, then `phone-chrome` and `phone-safari` once)
- **WHEN** the student reloads the page, and then reloads it again
- **THEN** the inputs hold the stored texts, the selects the stored labels, and the drag item the stored labels on their pictures with the others in the list, after each reload alike, whatever the order of the lists (the backend reshuffles `labels` on every read, so the order of the pool may change between the visits; the answer is placed by text and the order never matters), and "Start again" is enabled
- **AND** each answered item shows its result line and its three rows with the right label under the wrong one, no row is a tab stop, the unanswered item shows an empty view and no result, and each stored result is wrong, so "Check" stays and a press of "Check" without a change sends the stored answer again as one `PUT` (a stored right answer shows no "Check", web-student-content R4-S21)

#### Scenario: web-item-label-pictures/R7-S6 A changed item shows the note, no rows, and a stored label that is gone shows as unlabelled
- **GIVEN** a "pick" item answered `["cat", "dog", "Fox"]` with `itemChanged` true, `marks` and `acceptedAnswers` of three pictures, while the teacher has since renamed "dog" to "pup" (a component test; with the real backend the teacher edits the item through the API), in a second run the item now has four pictures, and in a third run two pictures (the last removed); in a "drag" run an item of three pictures with "dog" placed on picture 2 and renamed "pup" in the pool, and in a "type" run an item of three pictures answered with three texts after a fourth picture was added
- **WHEN** the page is shown, and in the first run the student then presses "Check"
- **THEN** the neutral status message "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.») stands inside the result block above the item result line, picture 2 shows "Choose" (the stored "dog" is not in the pool any more; no mark and no message until a Check) and the other two keep their labels
- **AND** the first run's "Check" shows (web-student-content R4-S23) and sends no request: `check` finds picture 2 unlabelled, marks it "Label this picture." and focuses its select; in a "drag" run the placed "dog" is dropped the same way and its group is marked, and a "type" run keeps every stored text, so only a changed picture count matters there
- **AND** all three runs show the item result line and no rows, also the first, where the units line up; the second run shows the new picture empty and reports the fitted array of four entries through `onAnswer` when the View mounts; the third run shows two pictures and reports the array cut to two, so the next Check is not refused by the backend at `answer`
- **AND** in all three runs, though the mount report changes the frame's value with no student edit (picture 2 to `null`, four entries, cut to two), only the note stands and no "Result of your previous answer" line is shown (web-student-content R5-S11)

#### Scenario: web-item-label-pictures/R7-S7 The teacher's results page shows the same rows, with no View, against the real backend
- **GIVEN** a teacher's results page (web-course-students R6) over an answers payload with a "pick" item in its snapshot, answered wrong as R7-S2's first run, a course whose content language cannot be read (`lang` is `''`), and in a second run a content language `en`, UI language `ru`; the same page against the real backend (Playwright) for a student who sent that answer
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, the result line and the three rows through `AnswerResultItem`, the pictures taken from the projected content with their thumbnails, with no View and no `correct` in the DOM, and with `lang` `''` no span of the rows carries a `lang` attribute, in the second run the label spans carry `en`
- **AND** `AnswerResult` reads its props only (`content`, `answer`, `marks`, `acceptedAnswers`, `lang`), is exported from the type's module for the pages of the teacher's overview (#481) and the homework review (#495), and mounts there with no frame

#### Scenario: web-item-label-pictures/R7-S8 After a result the View stays editable, and a new send replaces the rows
- **GIVEN** the item of R7-S2 shown with its result, in each of the three modes
- **WHEN** the student labels the picture that had no label (picture 2 with "dog" in the first run, picture 3 with "Fox" in the blank run of R7-S2; in the drag mode selects the label and presses "Put here" on it) without sending, and then presses "Check"; in a further run of an item whose result is `correct` the student changes a label, and then puts it back
- **THEN** after the change the rows, the item result and the right labels do not change (the first line of the result block is "Result of your previous answer" while the answer differs from the checked one, web-student-content R5-S6), the View carries no mark, icon or colour of the result, and the live region of the frame is not written; "Check" has the same label and is enabled
- **AND** the second `PUT` carries the new answer, the old result block stays with `aria-busy="true"` while it is held, and when the re-read returns the item result, the marks and the right labels are replaced together and the previous-answer line goes
- **AND** in the `correct` run "Check" is gone before the change, comes back with the change and goes again when the label is put back, with no request (web-student-content R4-S21 and R4-S22), and the previous-answer line stands only while the answer differs
- **AND** when a refused "Check" left unit marks on the edited right answer, the View drops a picture's mark when its value changes (R5-S4, R6-S4), while the frame keeps its unit errors until the next send (web-student-content R4-S24), so "Check" stays shown even when the checked answer is restored, and "goes again" holds only when no unit errors stand; a press then sends one `PUT`

#### Scenario: web-item-label-pictures/R7-S9 "Answer again" empties the View
- **GIVEN** an answered item of each mode with its result, and the student confirms "Answer again" (web-student-content R8)
- **WHEN** the delete succeeds
- **THEN** the View is remounted empty (no text, "Choose" everywhere, no label placed with every label back in the list and "Start again" disabled), the result block and "Answer again" are gone, and the View reports `[null, null, null]` once so that "Check" without a label marks every picture rather than posting `{answer: undefined}` ("Check" is back after "Answer again", also after a right answer, web-student-content R8-S4)
- **AND** focus is where web-student-content R8-S4 puts it ("Check"), never `<body>`, and no selection survives

#### Scenario: web-item-label-pictures/R7-S10 The rows fit a phone screen in English and Russian
- **GIVEN** an item of 12 pictures all wrong, labels of 100 letters (one with no space) among them, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** "Your label: ..." («Ваша подпись: ...») and "Right answer: ..." («Правильный ответ: ...») are stacked lines that wrap anywhere and are not clipped, the item result «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** the rows stand `--space-group` apart and the lines inside a row stand no further apart than `--space-adjacent` (computed styles), and the thumbnails stand on their own line under "Picture n", above the label lines, at both widths
