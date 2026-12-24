# Spec Delta

## ADDED Requirements

### Requirement: R17 Move an item to another part, lesson or course

The editor head's "Move" SHALL open a dialog with selects of course, lesson and part, offering courses with the current course's instruction and target language and never the item's own part, and SHALL send one `POST .../items/{itemId}/move`, asking to confirm first when the lesson changes. A move inside the lesson into loaded items keeps the item selected; after any other move the page stays and reports it, with a link for another lesson. Failures show in the dialog.

#### Scenario: web-content-structure/R17-S1 The dialog opens with the current course and lesson chosen
- **GIVEN** the open course "English B1" (instruction `en`, target `en`) with the lesson "Greetings", whose parts are "Vocabulary" (with the item "Theory", selected), "Dialogues" and "Quiz", and in a second run an item with no title of the type Theory
- **WHEN** the teacher presses "Move", named "Move: Theory"
- **THEN** a dialog titled "Move “Theory”" (the item's title, else its type's name) opens with the native selects "Course", "Lesson" and "Part" and the buttons "Cancel" and "Move item"
- **AND** "English B1 (this course)" and "Greetings (this lesson)" are preselected, "Part" shows "Choose a part…" and offers "Dialogues" and "Quiz" and not "Vocabulary"
- **AND** no move request has been sent

#### Scenario: web-content-structure/R17-S2 The selects depend on one another
- **GIVEN** the open course "Русский для начинающих" (instruction `en`, target `ru`), the courses "Русский 2" (`en`, `ru`), "English B1" (`en`, `en`), "Литература 9 класс" (`ru`, no target) and "Reading" (`en`, no target), "Русский 2" holding the lessons "Падежи" (parts "Разминка" and "Итоги") and "Слова" (one part, "Новые"), and in a second run the open course "Литература 9 класс" with a second `ru` course without a target
- **WHEN** the teacher opens the dialog, chooses another course, then a lesson, then another lesson, then the current course again
- **THEN** "Course" offers only the current course, first and labelled "(this course)", and the other courses with the same instruction and target language (a course without a target matches only courses without one)
- **AND** choosing a course loads its lessons and resets "Lesson" and "Part", and choosing a lesson loads its parts and resets "Part"; a list with exactly one candidate has it preselected (not after a gone target, R17-S18), else the placeholder "Choose a lesson…" or "Choose a part…" shows, and with no lesson chosen "Part" is disabled and shows "Choose a part…" (likewise "Lesson", with "Choose a lesson…", while no course is chosen)
- **AND** the primary button reads "Move item" while the current lesson is chosen, and "Continue" otherwise
- **AND** an answer for a course or lesson that is no longer chosen changes nothing

#### Scenario: web-content-structure/R17-S3 Lists that are loading
- **GIVEN** the course, lesson and part requests held, and in a second run only the lessons request of a newly chosen course held
- **WHEN** the dialog is open
- **THEN** all three selects are there from the start, each whose list has not arrived is disabled and shows "Loading…", and the primary button is disabled; in the second run "Part", with no lesson chosen, is disabled and shows "Choose a part…"
- **AND** focus is on "Cancel" when the dialog opens with its lists held, and moves to "Course" once it is loaded if focus is still on "Cancel", else it stays

#### Scenario: web-content-structure/R17-S4 A list that fails to load can be retried
- **GIVEN** in a first run the course list request fails with a server error, in a second run the lessons request and in a third run the parts request
- **WHEN** the dialog is opened
- **THEN** an alert stands above the buttons, "Your courses could not be loaded." in the first run and "Lessons and parts could not be loaded." in the others, with a secondary "Try again" in the place of the primary button
- **AND** the select whose list failed is disabled and shows its placeholder ("Choose a course…", "Choose a lesson…" or "Choose a part…"), not "Loading…"; "Part" is disabled while no lesson is chosen
- **AND** while the retry is pending "Try again" has `aria-disabled="true"`, keeps focus and ignores presses, and a retry that fails keeps the alert
- **AND** after a successful retry the alert goes, the primary button is back, and focus moves to "Course" if it is on "Try again" or "Cancel"
- **AND** choosing another course or lesson, where its select is enabled ("Course" in the second run, "Course" and "Lesson" in the third), removes the alert and loads that choice

#### Scenario: web-content-structure/R17-S5 No other part, no lesson, and a press with nothing chosen
- **GIVEN** the current lesson with only the item's part, another lesson with no part, and a matching course with no lesson
- **WHEN** the teacher chooses each in turn and presses the primary button, and in a further run presses it with several candidates and none chosen
- **THEN** a lesson with no candidate part shows the muted line "This lesson has no other part." under "Part", and a course with no lessons shows "This course has no lessons." under "Lesson"
- **AND** the press sends no request and shows "Choose a lesson." under "Lesson" when no lesson is chosen, else "Choose a part." under "Part", with that select `aria-invalid="true"` and focused
- **AND** a new choice removes the field error

#### Scenario: web-content-structure/R17-S6 A move to another part of the same lesson
- **GIVEN** the item "Theory" of "Vocabulary" selected, the part "Dialogues" with its items loaded, holding one item
- **WHEN** the teacher chooses "Dialogues" and presses "Move item"
- **THEN** with no confirm step, one `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}/move` is sent with `targetCourseId`, `targetLessonId` and `targetPartId` and no `position`
- **AND** the dialog closes, the row leaves "Vocabulary" and is last in "Dialogues", both counts change, the item stays selected with `?item` naming it, the head reads "Item 2 of 2 in “Dialogues”", the editor shows the same title and text, and both parts' items are requested again
- **AND** the hidden status "Item moved to “Dialogues”." is announced with no visible banner, and focus is on "Move"

#### Scenario: web-content-structure/R17-S7 A move to another lesson asks to confirm
- **GIVEN** the item "Theory" of the lesson "Greetings", the lesson "At the market" with the part "Dialogues", "Greetings" open for 3 students, in a second run for 1, and in a third run a lesson of another matching course
- **WHEN** the teacher chooses that lesson and part and presses "Continue"
- **THEN** the same dialog title shows the confirm step: "Move to “Dialogues” in “At the market” (English B1)?" (the chosen course's title), then "Moving to another lesson deletes the answers to this item, also of students whose lesson is closed, and removes it from homework.", then the count line "The lesson is open for 3 students. Their answers to this item will be deleted.", in the second run "The lesson is open for 1 student. Their answers to this item will be deleted."
- **AND** the buttons are the secondary "Back", focused, and the danger "Move item"; the two paragraphs above the count line are the dialog's description, they and the count line are in the normal text colour, and the dialog's top is anchored (web-client R50)
- **AND** one `GET .../items/{itemId}/delete-impact` of the item where it is now is sent, and no move request

#### Scenario: web-content-structure/R17-S8 The count never blocks the move
- **GIVEN** the confirm step with the count request held, in a second run answered 0, in a third run answered 500
- **WHEN** the step is shown and, in the first run, the count then answers 3
- **THEN** the line reads "Counting students…" while held, shows no text for 0 students and "Could not count the students who see this." for a failed read, in a polite status region there from the first frame, and the buttons do not move between these states
- **AND** the warning paragraph is shown in every state, "Move item" is enabled in every state, and focus stays on "Back"

#### Scenario: web-content-structure/R17-S9 Leaving the dialog sends nothing
- **GIVEN** the confirm step, and in further runs the first step
- **WHEN** the teacher presses "Back", and in the other runs "Cancel", Escape or the close button, on either step
- **THEN** "Back" returns to the first step with course, lesson and part still chosen and focus on "Continue", and the next "Continue" reads the count again
- **AND** "Cancel", Escape and the close button close the dialog with no move request, the item where it was, and focus on the head's "Move"
- **AND** in a further run the window crosses 64rem while the dialog is open, so the head is built again, and closing the dialog puts focus on that head's "Move", never on `<body>`
- **AND** in a further run on a phone the teacher goes back in the browser while the dialog is open, so no head is left: "Cancel" puts focus on the item's row, and a move that then succeeds puts it as R17-S6 or R17-S11 say, or on the row's neighbour when that place is gone, never on `<body>`

#### Scenario: web-content-structure/R17-S10 The dialog is locked while the move runs
- **GIVEN** the move request held, in a first run from the first step and in a second run from the confirm step
- **WHEN** the teacher double presses "Move item", presses Escape and presses the close button
- **THEN** one request is sent, "Move item" is disabled, reads "Moving…" with `aria-busy="true"` and keeps its width, the selects, "Cancel" or "Back" and the close button are disabled and the dialog stays open

#### Scenario: web-content-structure/R17-S11 After a move to another lesson the page stays
- **GIVEN** the items A, B, C of "Vocabulary" at 80rem and wider, B selected, the lesson "At the market" of the same course showing "1 part, 1 item" in the tree, and in further runs C and the only item of a part
- **WHEN** the teacher confirms the move to "At the market"
- **THEN** the dialog closes, the address keeps the lesson and drops `?item` by replacing the history entry, the row leaves, the pane shows its prompt, the source part's items are requested again, and "At the market" shows "1 part, 2 items" without a lessons-list request
- **AND** a visible success status "Item moved to “At the market”." is shown in the outline's status place above the parts, with the link "Open “At the market”" under it, and no "Item deleted." is announced
- **AND** focus is on the next row in the part, else the previous row, else that part's "Add item"
- **AND** in a further run with an outline longer than the window, scrolled down, and the same on phones, the status and its link are scrolled into the window without moving focus
- **AND** in a further run where the page's lessons list failed to load while the item's editor works, the message is announced through the page's hidden status and focus is on the load alert's "Try again", never on `<body>`

#### Scenario: web-content-structure/R17-S12 A move to a lesson of another course
- **GIVEN** the matching course "English B2" with the lesson "Travel" and the part "Words"
- **WHEN** the teacher confirms the move of an item of "English B1" to it
- **THEN** one `POST .../move` is sent with the ids of "English B2", "Travel" and "Words", the teacher stays on the page of "English B1" with the row gone and focus as in R17-S11, and the tree's lesson counts of this course change only for the open lesson
- **AND** the status reads "Item moved to “Travel”." and its link leads to `/teacher/courses/{c2}/lessons/{travel}?item={id}`

#### Scenario: web-content-structure/R17-S13 The link of the status
- **GIVEN** the status of R17-S11, and in a second run another item open with unsaved changes
- **WHEN** the teacher activates "Open “At the market”"
- **THEN** in the first run the target lesson opens with the moved item selected (on phones its editor view), and focus is on that page's `h1`, never on `<body>`
- **AND** in the second run "Discard changes?" is asked first (web-content-items R8)
- **AND** the status and its link are removed when another status takes their place and when the teacher opens a move dialog again

#### Scenario: web-content-structure/R17-S14 Unsaved changes are asked about first
- **GIVEN** an item with a changed title and text
- **WHEN** the teacher presses "Move", presses "Keep editing", presses "Move" again and presses "Discard changes", and then "Cancel" in the move dialog
- **THEN** the first press opens the "Discard changes?" dialog and no move dialog, and "Keep editing" keeps the typed values with focus on "Move"
- **AND** "Discard changes" shows the saved title and text and opens the move dialog, and after "Cancel" the saved version stays, with focus on "Move"

#### Scenario: web-content-structure/R17-S15 The target part is full
- **GIVEN** the move answered 409 `ITEM_LIMIT_REACHED`, in a first run from the first step and in a second run from the confirm step
- **WHEN** the teacher presses "Move item"
- **THEN** the dialog is on the first step with course, lesson and part still chosen, an alert "“Dialogues” has reached the item limit. Choose another part or delete an item there." stands above the buttons, and focus is on the primary button
- **AND** choosing another part removes the alert

#### Scenario: web-content-structure/R17-S16 The languages do not match
- **GIVEN** the move answered 409 `LANGUAGE_PAIR_MISMATCH` from the confirm step, and in a second run a lesson copy answered with the same code
- **WHEN** the teacher presses "Move item", and in the second run "Copy lesson"
- **THEN** the alert reads "The course languages do not match. Choose a course with the same languages.", in the first run above the buttons of the first step with the choices kept and focus on the primary button, and in the second run in the copy dialog

#### Scenario: web-content-structure/R17-S17 The item is no longer where it was
- **GIVEN** in a first run the move answered 404 `NOT_FOUND` while the chosen course, lesson and part are all still listed, and in a second run the confirm step's count answered 404
- **WHEN** the answer arrives, and the teacher presses "Close", in further runs Escape or the close button
- **THEN** in the first run the course, lesson and part lists are read again while the dialog stays busy, and in both runs the dialog then holds only the alert "This item is no longer in this part. It may have been moved or deleted." and the secondary button "Close", focused
- **AND** closing shows the gone path of web-content-items R3-S21 and R3-S28: the alert "This item no longer exists. The list has been updated.", the row removed, the lists requested again and focus on a neighbour

#### Scenario: web-content-structure/R17-S18 The chosen course, lesson or part is gone
- **GIVEN** the move answered 404 `NOT_FOUND`, one per run because the chosen course, the chosen lesson (of the current course in one run, of another course in a second) or the chosen part was deleted elsewhere: the chosen part from the first step and from the confirm step, a chosen course or lesson from the confirm step
- **WHEN** the answer arrives
- **THEN** the lists are read again, the target first, and the first step is shown with the gone select back to its placeholder, also when exactly one candidate is left (the selects under it reset), its list updated and focus on it
- **AND** an alert stands above the buttons: "“English B2” no longer exists. The list has been updated." for a course, "That choice no longer exists. The list has been updated." for a lesson or part
- **AND** a press of the primary button with that select empty sends no request and shows the field error "Choose a course.", "Choose a lesson." or "Choose a part." under it, as in R17-S5, and a new choice removes the alert
- **AND** a lessons or parts request of a chosen course or lesson other than the current ones (R17-S19) that answers 404 while the dialog loads it does the same

#### Scenario: web-content-structure/R17-S19 The current course or lesson is gone
- **GIVEN** one per run: (1) the dialog's course list lacks the current course; (2) the parts request of the current lesson, sent by the dialog, answers 404; (3) the current course's lesson list, read by the dialog, lacks the current lesson; (4) the move answers 404 with the chosen course the current one, and its lesson list lacks the current lesson, or with any chosen course and the course list lacks the current course; (5) the current lesson is gone while the chosen target is in another course; (6) the page's own parts request, held after "Try again" of its load alert, answers 404 while the move dialog is open
- **WHEN** the dialog is opened, in runs 4 and 5 "Move item" is confirmed, in run 5 "Close" is then pressed, and in run 6 the held request answers
- **THEN** in every run but the fifth the dialog closes and the page shows the lesson not-found state of R9-S6 with focus on its `h1`, never on `<body>`
- **AND** in the fifth run the dialog shows the gone state of R17-S17, and after "Close" the page shows the lesson not-found state as in web-content-items R3-S28

#### Scenario: web-content-structure/R17-S20 The lists cannot be read after a 404
- **GIVEN** the move answered 404 `NOT_FOUND` and the list read that follows fails with a server error
- **WHEN** the teacher presses "Try again"
- **THEN** before it, the dialog shows the load alert of R17-S4 with "Try again" focused, on the first step
- **AND** after a successful retry the dialog tells what is gone as R17-S17 to R17-S19 say

#### Scenario: web-content-structure/R17-S21 Other failures and an ended session
- **GIVEN** the move answered 500, in a second run no answer, in a third run 403 `CSRF_INVALID`, each from the first step and from the confirm step, and in a fourth run a list, count or move request answered 401
- **WHEN** the teacher presses "Move item"
- **THEN** in the first three runs the dialog stays on its step with its choices and the translated error as an alert, above the buttons on the first step and below them on the confirm step, focus is on "Move item", and pressing it again sends the request again with the alert gone while it runs
- **AND** in the fourth run the session-ended flow of web-auth R6 runs and the login page is shown with no dialog left open

#### Scenario: web-content-structure/R17-S22 A move against the real backend
- **GIVEN** a teacher with two `en` courses of one language pair and two `ru` courses without a target, each with a lesson, a part and, in the source, an item, the one of the `ru` pair titled «Слова»
- **WHEN** the teacher moves the item to the other course in each pair and follows the link
- **THEN** the item is last in the target part with its title and text, «Слова» and other Cyrillic text kept, and is gone from the source part, also after a reload

#### Scenario: web-content-structure/R17-S23 A move inside the lesson into a part whose items are not loaded
- **GIVEN** the items A, B, C of "Vocabulary" at 80rem and wider, B selected, the items of "Dialogues" still loading, and in a second run failed to load
- **WHEN** the teacher chooses "Dialogues", presses "Move item" and the move answers
- **THEN** the dialog closes, the row of B leaves "Vocabulary", `?item` is dropped by replacing the history entry, the pane shows its prompt, no "Item deleted." is announced, and the items of "Vocabulary" and "Dialogues" are requested again
- **AND** a visible success status "Item moved to “Dialogues”." is shown in the outline's status place with no link
- **AND** the status is scrolled into the window as in R17-S11
- **AND** focus is on C, the next row, else the previous row, else that part's "Add item"
- **AND** once the items of "Dialogues" load, B is a row there, and the open lesson's count line in the tree never changes, before or after

#### Scenario: web-content-structure/R17-S24 A reload that fails after a move
- **GIVEN** the target part's items loaded and the items requests sent after the move answered 500, in a first run a move inside the lesson and in a second run a move to another lesson
- **WHEN** the move answers and then the reloads fail
- **THEN** the rows as they are after the move stay, under the alert "The items could not be loaded." with "Try again" of each part whose reload failed (web-content-items R3-S12)
- **AND** in the first run the item stays selected with `?item` naming it and focus on "Move"; in the second the status, its link and the focus are as in R17-S11

### Requirement: R26 Item move in Russian, on phones and by keyboard

With the UI language `ru` the move dialog, its messages and the statuses SHALL show Russian text that follows `design-code.md` "Copy and languages". The dialog SHALL fit 360 CSS px in both languages and work at 200% zoom. It SHALL be a native `<dialog>`, usable and closable by keyboard in a meaningful order.

#### Scenario: web-content-structure/R26-S1 The dialog and its results read in Russian
- **GIVEN** the UI language `ru`, the course "Английский B1" with the lesson "Приветствия" and the item «Теория», and the matching course "Английский B2"
- **WHEN** the teacher goes, one run each, through: the first step loading, ready and in each failed load; no other part; no lessons; a press with nothing chosen; the confirm step; a held move; a move inside the lesson and to another lesson; the full part; the language mismatch; each gone state
- **THEN** the title is «Переместить «Теория»», the fields «Курс», «Урок», «Часть», the current options «… (этот курс)» and «… (этот урок)», the buttons «Отмена», «Продолжить», «Переместить элемент», «Перемещение…», «Назад», «Закрыть» and «Повторить попытку»
- **AND** the texts read «Загрузка…», «Выберите курс…», «Выберите урок…», «Выберите часть…», «Выберите курс.», «Выберите урок.», «Выберите часть.», «В этом уроке нет другой части.», «В этом курсе нет уроков.», «Не удалось загрузить список курсов.», «Не удалось загрузить уроки и части.», «Переместить в часть «Диалоги» урока «На рынке» (курс «Английский B1»)?», «При переносе в другой урок ответы на этот элемент удаляются, в том числе у учеников с закрытым уроком, а сам элемент убирается из домашних заданий.», «В части «Диалоги» достигнут предел числа элементов. Выберите другую часть или удалите элемент в этой.», «Языки курсов не совпадают. Выберите курс с теми же языками.», «Этого элемента больше нет в этой части. Возможно, его переместили или удалили.», «Курса «Английский B2» больше нет. Список обновлён.», «Выбранного больше нет. Список обновлён.», «Элемент перемещён в часть «Диалоги».», «Элемент перемещён в урок «На рынке».» and «Открыть урок «На рынке»»
- **AND** each one-letter word is followed by a non-breaking space and no text is English

#### Scenario: web-content-structure/R26-S2 The count sentence in Russian
- **GIVEN** the UI language `ru` and the count answered 1, 2, 5, 11 and 21, one per run
- **WHEN** the confirm step is shown
- **THEN** for 1 and 21 the line reads «Урок открыт для 1 ученика. Ответы на этот элемент будут удалены.» (with 21 for 21), and for 2, 5 and 11 «Урок открыт для 2 учеников. Ответы на этот элемент будут удалены.» (with the count's number)
- **AND** the loading line reads «Подсчёт учеников…» and the failure line «Не удалось подсчитать учеников, которые это видят.»

#### Scenario: web-content-structure/R26-S3 The dialog fits a phone in both languages
- **GIVEN** `en` and `ru` runs at 360 CSS px with 200-letter Cyrillic course, lesson, part and item titles without spaces
- **WHEN** the teacher opens the first step, the confirm step, the limit alert, a failed move on the confirm step and the gone state
- **THEN** the page has no horizontal scroll, the dialog fits the screen and scrolls inside itself when taller than the viewport, two buttons are stacked with "Cancel" or "Back" above the primary or danger one, and texts wrap without truncation (a closed native select may clip its option)

#### Scenario: web-content-structure/R26-S4 Keyboard order, Escape and focus return
- **GIVEN** a teacher with an item open, at 64rem and wider
- **WHEN** the teacher opens the dialog with Enter on "Move", tabs through both steps and presses Escape
- **THEN** the first step's order is the close button, "Course", "Lesson", "Part", "Cancel" and the primary button, and the confirm step's the close button, "Back" and "Move item"
- **AND** Tab does not leave the open dialog, and after Escape focus is on "Move"

#### Scenario: web-content-structure/R26-S5 On phones after a move
- **GIVEN** the editor view at 360 CSS px of the second of three items
- **WHEN** the teacher moves it to another part of the lesson whose items are loaded, in a second run to another lesson, and in a third run to a part of the lesson whose items are not loaded
- **THEN** in the first run the editor view stays on the item with its new position line, the status is announced and focus is on "Move"
- **AND** in the second run the outline is shown with `?item` removed and the editor's history entry replaced, the row is gone, focus is on the next row, else the previous one, else "Add item", and the success status with its link is visible
- **AND** in the third run the outline is shown as in the second, with the success status "Item moved to “Dialogues”." and no link (R17-S23)
- **AND** in the second and third runs that status region is in the outline before the message is put into it

#### Scenario: web-content-structure/R26-S6 The dialog works at 200% zoom
- **GIVEN** a lesson page at 200% browser zoom
- **WHEN** the teacher opens the dialog, reaches the confirm step and moves the item to another lesson
- **THEN** the page has no horizontal scroll and no control or text of the dialog, the status or the link is clipped

## MODIFIED Requirements

### Requirement: R21 Part and item counts on lesson rows

Each lesson row of the lesson page's tree SHALL show under the name a muted line with the lesson's part and item counts, in the UI language, zeros included, from the lessons list. Once the open lesson's parts load, its line SHALL count the parts and items the page shows, with no further request, keeping the last item count while not all items are loaded. A move to another lesson SHALL add one item to its row. A row whose listed counts are missing or invalid SHALL have no line.

#### Scenario: web-content-structure/R21-S1 Every lesson row shows its counts from the lessons list
- **GIVEN** the lessons list answers "Greetings" (current) with `partCount` 3 and `itemCount` 12, "At the market" with 1 and 1, and "Past simple" with 0 and 0, and the loaded parts and items of "Greetings" agree with its counts
- **WHEN** the teacher opens the lesson page of "Greetings" at 80rem and wider, then expands "At the market" and collapses "Greetings"
- **THEN** the rows show under their names "3 parts, 12 items", "1 part, 1 item" and "0 parts, 0 items", on the current and the other rows alike, collapsed or expanded
- **AND** the lessons list was requested once, and no parts or items of another lesson were requested for a count

#### Scenario: web-content-structure/R21-S2 Russian counts use the Russian plural forms
- **GIVEN** the UI language is `ru` and four lessons with the part and item counts 1 and 1, 2 and 3, 5 and 11, and 21 and 22, the first of them open, its loaded parts and items agreeing with its counts
- **WHEN** the tree is shown
- **THEN** the lines read «1 часть, 1 элемент», «2 части, 3 элемента», «5 частей, 11 элементов» and «21 часть, 22 элемента», each with a non-breaking space between the number and its word

#### Scenario: web-content-structure/R21-S3 Adding and deleting a part updates the open lesson's counts
- **GIVEN** the open lesson shows "2 parts, 3 items" and all its items are loaded
- **WHEN** the teacher adds a part, and then deletes a part that holds 2 items
- **THEN** the line reads "3 parts, 3 items" and then "2 parts, 1 item", without another lessons-list request
- **AND** the other rows do not change

#### Scenario: web-content-structure/R21-S4 Adding and deleting an item updates the open lesson's counts
- **GIVEN** the open lesson shows "1 part, 1 item" and its items are loaded
- **WHEN** the teacher adds a ready-made item from the picker, then saves a new drafted item for the first time, then deletes one item
- **THEN** the line reads "1 part, 2 items", "1 part, 3 items" and "1 part, 2 items" in turn, without another lessons-list request

#### Scenario: web-content-structure/R21-S5 A part or item found already gone leaves the count
- **GIVEN** the open lesson shows "2 parts, 4 items" with all items loaded, 2 in each part
- **WHEN** the teacher deletes an item of the first part that the backend answers with 404, and then renames the second part, which the backend answers with 404
- **THEN** once the gone item leaves the rows the line reads "2 parts, 3 items", and once the gone part leaves it reads "1 part, 1 item"
- **AND** the lessons list is not requested again

#### Scenario: web-content-structure/R21-S6 What changes no row changes no count
- **GIVEN** the open lesson shows "2 parts, 3 items" with all items loaded
- **WHEN** the teacher, in separate runs, gets a server error or no answer for adding or deleting a part or an item, moves a part or an item up or down, or starts a new item draft without saving it
- **THEN** the line still reads "2 parts, 3 items" and the lessons list is not requested again

#### Scenario: web-content-structure/R21-S7 Items still loading or failed keep the last item count
- **GIVEN** the list says 2 parts and 5 items for the open lesson, the first part's items load with 2 rows and the second part's request is held, and in a second run fails
- **WHEN** the teacher adds an item to the first part, and later the second part's items load with 3 rows, after "Try again" in the second run
- **THEN** until they load the line reads "2 parts, 5 items", also while the request is retried, with no error or loading state of its own
- **AND** once they load it reads "2 parts, 6 items"

#### Scenario: web-content-structure/R21-S8 A rename keeps the line and a lesson added from the tree shows zeros
- **GIVEN** the open lesson "Greetings" shows "2 parts, 3 items"
- **WHEN** the teacher renames it from the head, and then adds the lesson "Numbers" from the tree, both answered without counts
- **THEN** the renamed row still shows "2 parts, 3 items"
- **AND** the row "Numbers" shows "0 parts, 0 items"
- **AND** in a second run, where the parts request failed and "Try again" is held while the teacher adds "Numbers" from the tree, the row still shows "0 parts, 0 items" after that older lessons request answers without "Numbers"

#### Scenario: web-content-structure/R21-S9 A missing or invalid count hides only that row's line
- **GIVEN** the lessons list answers one lesson with valid counts, and others, one of them the open lesson, with a count that is missing, negative, not an integer or not a number
- **WHEN** the lesson page is shown
- **THEN** the list loads with no error, the valid row has its line, and each of the other rows has its name and chevron and no count line, the open lesson's also after its parts and items load

#### Scenario: web-content-structure/R21-S10 The count is plain text and names of controls do not change
- **GIVEN** the row "Greetings" shows "3 parts, 12 items"
- **WHEN** the tree is read by assistive technology and used by keyboard
- **THEN** the link is still named "Greetings" and the chevron "Show parts: Greetings", neither has a description from the count, and the tab order is unchanged
- **AND** the count is plain text in the lesson's list item after the link, not hidden from assistive technology, not a live region and not a link or button

#### Scenario: web-content-structure/R21-S11 Long names and counts wrap inside the tree
- **GIVEN** the UI language is `ru`, a lesson with a 200-letter Cyrillic title without spaces and a lesson with 20 parts and 1000 items, the long-title one open, its loaded parts and items agreeing with its counts
- **WHEN** the tree is shown in place at 80rem, and in a second run in the drawer at 1024 CSS px
- **THEN** the count starts where the name starts, below it, and name and count wrap without truncation or overlap
- **AND** neither the tree nor the page scrolls horizontally

#### Scenario: web-content-structure/R21-S12 The open lesson shows the list's counts while its parts are not loaded
- **GIVEN** the lessons list says 2 parts and 5 items for the open lesson, and its parts request fails with a server error
- **WHEN** the teacher presses "Try again" (held), the retry answers a list saying 3 parts and 7 items and fails for the parts again, and a later "Try again" loads the parts and items
- **THEN** after the first failure and while the retry is held the line reads "2 parts, 5 items", never zeros
- **AND** after the failed retry it reads the newer list's "3 parts, 7 items"
- **AND** once the parts and items load it counts the rows the page shows

#### Scenario: web-content-structure/R21-S13 Loaded rows win over a list that disagrees
- **GIVEN** the lessons list says 2 parts and 5 items for the open lesson, its parts request answers 3 parts, and their items requests, held at first, answer 7 items in all
- **WHEN** the teacher opens the lesson page, and the items requests then answer
- **THEN** while the items are held the line reads "3 parts, 5 items", and once they load "3 parts, 7 items", without another lessons-list request

#### Scenario: web-content-structure/R21-S14 A failed reload after a delete keeps the new count
- **GIVEN** the open lesson shows "2 parts, 6 items" with all items loaded, and the items request that follows a delete fails with a server error
- **WHEN** the teacher deletes an item
- **THEN** the part keeps its other rows under the reload-failed notice and the line reads "2 parts, 5 items"

#### Scenario: web-content-structure/R21-S15 A move of an item to another lesson updates both rows
- **GIVEN** the open lesson "Greetings" shows "2 parts, 3 items" with all items loaded and "At the market" shows "1 part, 1 item", and in a second run the listed counts of "At the market" are invalid
- **WHEN** the teacher moves an item of "Greetings" to "At the market" (R17-S11)
- **THEN** "Greetings" reads "2 parts, 2 items" and "At the market" "1 part, 2 items", without a lessons-list request
- **AND** in the second run "At the market" still has no count line
