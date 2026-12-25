## MODIFIED Requirements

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
- **GIVEN** one per run: (1) the dialog's course list lacks the current course; (2) the parts request of the current lesson, sent by the dialog, answers 404; (3) the current course's lesson list, read by the dialog, lacks the current lesson; (4) the move answers 404 with the chosen course the current one, and its lesson list lacks the current lesson, or with any chosen course and the course list lacks the current course; (5) the current lesson is gone while the chosen target is in another course; (6) the page's own parts request, held after "Try again" of its load alert, answers 404 while the move dialog is open; (7) the current course's lessons request, sent after a new choice, answers 404; (8) the move answers 404 with the chosen course the current one, the course list still holds it, and its lessons request answers 404; (9) the current course's lessons request, sent on opening, answers 404 while the course and parts reads succeed; (10) that request fails with a server error and, sent again by "Try again", answers 404; (11) to (13) run 6 with a move sent while its request is held
- **WHEN** the dialog is opened; in runs 4, 5 and 8 "Move item" is pressed, and confirmed where the confirm step shows; in run 5 "Close" is then pressed; in run 6 the held request answers; in run 7 the teacher chooses another course and then the current one again; in run 10 "Try again" is pressed; in runs 11 to 13 "Move item" is pressed, the held request answers and then the move: 200 to a move from the first step in run 11, 200 to a move to another lesson from the confirm step in run 12, 404 `NOT_FOUND` in run 13
- **THEN** in every run but the fifth the dialog closes and the page shows the lesson not-found state of R9-S6 with focus on its `h1`, never on `<body>`
- **AND** in the fifth run the dialog shows the gone state of R17-S17, and after "Close" the page shows the lesson not-found state as in web-content-items R3-S28
- **AND** one rule decides every 404: an answer the dialog still waits for that shows the current course or lesson gone ends in the not-found state; any other 404 it waits for is a gone target (R17-S18) or a gone item (R17-S17)
- **AND** in runs 11 to 13, when the move answers after the not-found state shows, nothing is announced, no request is sent, the address does not change and focus stays on the `h1`

#### Scenario: web-content-structure/R17-S20 The lists cannot be read after a 404
- **GIVEN** the move answered 404 `NOT_FOUND` and the list read that follows fails with a server error
- **WHEN** the teacher presses "Try again"
- **THEN** before it, the dialog shows the load alert of R17-S4 with "Try again" focused, on the first step
- **AND** after a successful retry the dialog tells what is gone as R17-S17 to R17-S19 say
- **AND** in further runs "Try again" is pressed, the course list read of the retry is held and the teacher makes a new choice (another course after a failed lessons read, another lesson after a failed parts read): when the read then fails, the choice and its lists stay, the selects are enabled as for any choice, no alert is shown, the primary button is back and focus stays on the select just used
- **AND** in a further run, after a failed lessons read, the teacher chooses a third course, neither the move's target nor the current one, and the held read answers a list without that third course: the "Course" options and the choice of it stay, and no alert is shown
- **AND** in a further run it answers a list without the current course: the dialog closes and the page shows the not-found state as in R17-S19
- **AND** in a further run after a failed lessons read, the chosen lesson having had two parts to choose from, "Try again" is pressed, the parts read of the retry is held and the teacher chooses the other part: when the read answers, the chosen part stays and no alert is shown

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
