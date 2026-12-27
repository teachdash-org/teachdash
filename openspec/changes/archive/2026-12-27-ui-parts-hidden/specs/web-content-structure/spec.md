## ADDED Requirements

### Requirement: R28 A teacher sees which parts are hidden and shows or hides one

The lesson page SHALL mark a part with `hidden` true as "Hidden from students" on its head and in the tree and drawer. Each part head SHALL offer "Show to students" or "Hide from students", with no confirmation. A success SHALL be announced; a failure SHALL keep the state and say so. The answer SHALL change only the part's `hidden` and `updatedAt`. No show or hide, nor the 404 of a deleted part, SHALL drop typed text, an open draft or an unsaved title.

#### Scenario: web-content-structure/R28-S1 A hidden part is marked and shows its actions
- **GIVEN** the lesson page at 80rem and wider, UI language `en`, with the parts "Vocabulary" (`hidden` false), "Page 1" (`hidden` true, two items) and "Dialogues" (no `hidden` property), each with items, nothing selected or focused
- **WHEN** the page is shown
- **THEN** the head of "Page 1" has a neutral badge with the text "Hidden from students" after its count, the `h2` keeps the name "Page 1" and is described by the mark, and the head shows all its actions, the last being "Show to students" named "Show to students: Page 1"
- **AND** in the tree the link of "Page 1" has a muted line "Hidden from students" under the name, the mark being part of the link's name
- **AND** the item rows of "Page 1" have no badge, "Vocabulary" and "Dialogues" have no mark, and their actions follow the reveal rule, "Page 1" not counting to the three of R9-S29
- **AND** in select mode the badge stays and no part has actions

#### Scenario: web-content-structure/R28-S2 Hiding a visible part
- **GIVEN** the part "Vocabulary" that is not hidden, its head revealed
- **WHEN** the teacher presses "Hide from students: Vocabulary" and the `PUT` `.../parts/{partId}/hidden` answers 200 with `hidden` true
- **THEN** exactly one `PUT` with no body was sent and no dialog opened
- **AND** the head and the tree show the mark, the button reads "Show to students" and keeps focus, and the head stays shown when focus leaves it, as that of a hidden part
- **AND** the page's hidden status says "Part “Vocabulary” is hidden from students." and no visible success banner appears

#### Scenario: web-content-structure/R28-S3 Showing a hidden part
- **GIVEN** the hidden part "Page 1" with items, no item selected, at 80rem and wider
- **WHEN** the teacher presses "Show to students: Page 1" and the `DELETE` `.../parts/{partId}/hidden` answers 200 with `hidden` false
- **THEN** exactly one `DELETE` was sent, the mark leaves the head and the tree, and the hidden status says "Part “Page 1” is shown to students."
- **AND** the button reads "Hide from students", keeps focus, and the head stays shown as the part of the last action (R9-S25)

#### Scenario: web-content-structure/R28-S4 While the call runs a second press and other actions are ignored
- **GIVEN** a hidden part whose `DELETE` is held, a part item selected with a typed change, and in a further run a visible part and its held `PUT`
- **WHEN** the teacher presses the pressed button twice more, then "Rename", "Up" and "Delete" of a part, "Add part" and the item's "Save"
- **THEN** one visibility request was sent and nothing else, and no dialog opens
- **AND** the pressed button has `aria-disabled="true"`, keeps its label, its width and focus, and the mark still shows the state before the press
- **AND** in a further run, while another item request is held, a press on "Hide from students" sends nothing

#### Scenario: web-content-structure/R28-S5 A part with an item of an unfinished homework is not hidden
- **GIVEN** the part "Vocabulary" that is not hidden, in `en` and in a second run `ru`
- **WHEN** the teacher presses "Hide from students" and the `PUT` answers 409 `ITEM_IN_HOMEWORK`
- **THEN** an alert in that part, under its action line, reads "An item of this part is in a homework that is not finished." («Задание из этой части есть в незавершённой домашней работе.») and describes the button
- **AND** the part is not marked, focus stays on the button, and the alert goes at the next press of a part action
- **AND** the parts list is read again

#### Scenario: web-content-structure/R28-S6 Any other failure keeps the state and says so
- **GIVEN** a visible part, and in turn its `PUT` answering 500, answering 403 `CSRF_INVALID`, failing on the network, running into the time out, and answering 401
- **WHEN** the teacher presses "Hide from students"
- **THEN** in the first four runs the generic error alert stands in that part, focus stays on the button, the part is not marked and a new press sends again
- **AND** in the first four runs the parts list is read again: when it answers the part with `hidden` true the mark and "Show to students" are shown, the alert staying
- **AND** the 401 runs the session-ended flow of web-auth R6, as for every part action

#### Scenario: web-content-structure/R28-S7 A part or lesson deleted meanwhile
- **GIVEN** the hidden part "Page 1" between two parts, and in turn: the part deleted in another tab; the lesson deleted; a 404 while the list read again still holds the part; a 404 while that read fails
- **WHEN** the teacher presses "Show to students: Page 1" and the `DELETE` answers 404 `NOT_FOUND`
- **THEN** the parts list is read again, the part leaves, "This part no longer exists. The list has been updated." is shown and focus goes to the next part's heading, unless the teacher moved it meanwhile
- **AND** with the lesson gone the page shows the not-found state of R9-S6 with focus on its `h1`
- **AND** with the part still listed it stays, with the generic error alert
- **AND** with the read failed the part stays with the generic error alert, the list's load-failed alert with "Try again" is shown, and a new press of the button sends again

#### Scenario: web-content-structure/R28-S8 The part was already hidden or shown elsewhere
- **GIVEN** a part shown as visible that another tab has hidden, and in a second run a part shown as hidden that another tab has shown
- **WHEN** the teacher presses its button and the call answers 200
- **THEN** the mark and the button show the answered state, the success is announced as after a change, and no error is shown

#### Scenario: web-content-structure/R28-S9 A late answer undoes no newer change of the list
- **GIVEN** the parts "A", "B" and "C", the items request of "C" held and the `PUT` for "A" held
- **WHEN** the items request of "C" answers 404 and the parts read answers "A" renamed to "A2", no "C", a new part "D" and "B" moved first, and the `PUT` then answers 200 with the part under its old title and position, the parts read after it held
- **THEN** the list holds "B", "A2", "D" in the newer order, without "C", and only "A2" is marked as hidden
- **AND** in a second run a parts read that started before the `PUT` answered and answers after it, with "A" not hidden, does not remove the mark

#### Scenario: web-content-structure/R28-S10 Typed text survives a show, a hide and a 404
- **GIVEN,** one per run, an open saved item with a typed, unsaved change of text and title, and an open new draft with typed text and title, in the part "Vocabulary"
- **WHEN** the teacher hides "Vocabulary", shows it again, and in further runs presses the button of another part that another tab has deleted
- **THEN** the typed text and title and the draft stay as typed, the item stays open with "Unsaved changes", and no items request of "Vocabulary" is sent
- **AND** when the pressed part that answers 404 is the one that holds the open changed item, the editor shows the gone state with the typed text kept (web-content-items R1-S39)

#### Scenario: web-content-structure/R28-S11 The pressed button keeps its place
- **GIVEN** a scrolled lesson page and, one per run: no hidden part, so "Show all hidden parts" appears with the answer; one hidden part, so it leaves; a button label that wraps the action line in another way
- **WHEN** the teacher presses a part's show or hide button and the call answers 200 after more than 500 ms
- **THEN** the pressed button keeps its distance to the top of the window, as far as the document allows

### Requirement: R29 A teacher shows all hidden parts of a lesson

While a part is hidden and select mode is off, the lesson page SHALL offer "Show all hidden parts" above the list. A press SHALL send one show-all, busy until answered. A success SHALL remove every mark, say so and focus the `h1`; a failure SHALL keep the marks and say so. The answer SHALL change only `hidden` and `updatedAt` of listed parts, and, unless the lesson is gone, no typed text, draft or unsaved title SHALL be dropped.

#### Scenario: web-content-structure/R29-S1 The button stands only while a part is hidden
- **GIVEN** lessons with one hidden part, with all parts hidden, with none hidden and with no part, and the first also in select mode
- **WHEN** each page is shown
- **THEN** the first two show one secondary button "Show all hidden parts" in its own row above the list, and the others show none

#### Scenario: web-content-structure/R29-S2 Every part is shown and focus goes to the lesson title
- **GIVEN** two hidden and one visible part, and one of the hidden ones already shown in another tab
- **WHEN** the teacher presses "Show all hidden parts" and the `POST` `.../parts/show-all` answers 200 with all parts visible
- **THEN** exactly one `POST` with no body was sent, no dialog opened, no head or tree link has the mark and every button reads "Hide from students"
- **AND** the button is gone, a success banner reads "All parts are shown to students." and focus is on the lesson's `h1`, unless the teacher moved it meanwhile; no button's place is held

#### Scenario: web-content-structure/R29-S3 While the call runs
- **GIVEN** the `POST` held
- **WHEN** the teacher presses the button twice and then "Rename" of a part and "Show to students" of another
- **THEN** one `POST` was sent and nothing else
- **AND** the button reads "Showing…", has `aria-disabled="true"`, keeps its width and focus, and the marks stay

#### Scenario: web-content-structure/R29-S4 Show all that fails
- **GIVEN** two hidden parts and, in turn, the `POST` answering 500, answering 403, failing on the network, running into the time out, answering 404 and answering 401
- **WHEN** the teacher presses the button
- **THEN** after 500, 403, the network failure and the time out the page's danger banner shows the generic error, the marks stay, the button stays with focus, and a new press sends again
- **AND** after each of those four the parts are read again: when all answer as visible, the marks and the button go and focus is on the `h1`, unless the teacher moved it meanwhile
- **AND** the 404 shows the not-found state of R9-S6 with focus on its `h1`, and the 401 runs the session-ended flow of web-auth R6

#### Scenario: web-content-structure/R29-S5 The button goes with the last hidden part
- **GIVEN** two hidden parts
- **WHEN** the teacher shows the first with its own "Show to students", and then the second
- **THEN** after the first the "Show all hidden parts" button is still there
- **AND** after the second it is gone, and focus stays on the pressed part button, which keeps its place (R28-S11)

#### Scenario: web-content-structure/R29-S6 A late show-all answer keeps newer changes and typed text
- **GIVEN** hidden parts "A", "B" and "C", an open item of "A" with typed, unsaved text and title, the items request of "C" held, and the `POST` held
- **WHEN** the items request of "C" answers 404 and the parts read answers "A" renamed, no "C" and a new part "D", and the `POST` then answers the three old parts, the parts read after it held
- **THEN** the list holds "A" under its new title, "B" and "D", without "C", with "A" and "B" not marked
- **AND** the typed text and title of the open item are unchanged

### Requirement: R30 Hidden parts in Russian, on phones and by keyboard

Every string of R28 and R29 SHALL be shown in the UI language, English or Russian. At 360 CSS px the page SHALL have no horizontal scroll, and the marks SHALL wrap and not be cut. Every control SHALL work by keyboard and keep focus after its own press, except "Show all hidden parts", which leaves the page.

#### Scenario: web-content-structure/R30-S1 The Russian texts
- **GIVEN** the UI language `ru`, a hidden part «Страница 1» and a visible part «Разминка» of a lesson with Cyrillic titles
- **WHEN** the teacher shows and hides each, presses the show-all button while it is held, and lets it succeed
- **THEN** the page reads «Скрыто от учеников», «Открыть ученикам», «Скрыть от учеников» (named with «: » and the part title), «Открыть все скрытые части» and «Открытие…»
- **AND** the announcements and banner read «Часть «Страница 1» открыта ученикам.», «Часть «Разминка» скрыта от учеников.» and «Все части открыты ученикам.», with no English text

#### Scenario: web-content-structure/R30-S2 A phone screen
- **GIVEN** a hidden part with a 200-letter Cyrillic title without spaces and a visible part, at 360 CSS px, in `ru` and in `en`
- **WHEN** the lesson page is shown
- **THEN** the title, the mark and the actions wrap, nothing is cut, the page has no horizontal scroll, and "Show all hidden parts" is shown in full

#### Scenario: web-content-structure/R30-S3 By keyboard
- **GIVEN** a hidden part "Page 1" and a visible part "Vocabulary" at 80rem and wider
- **WHEN** the teacher tabs into the outline and activates "Show to students" with Enter and "Hide from students" with Space
- **THEN** the order is "Show all hidden parts", then each part's "Delete", "Rename", "Up", "Down" and its show or hide button, disabled ones skipped
- **AND** focus stays on the pressed button after each answer

#### Scenario: web-content-structure/R30-S4 The drawer and a touch screen at 64rem
- **GIVEN** a hidden part with items, none selected, at 1024 CSS px on a touch screen, in `ru`
- **WHEN** the page is shown and the drawer is opened
- **THEN** the hidden part's head shows its actions without a selection, "Rename" included
- **AND** the drawer's link of that part has the line «Скрыто от учеников»

### Requirement: R31 Items of a hidden part are treated as teacher-only items

Where the teacher picks items or follows, an item of a hidden part SHALL be treated as teacher-only: not tickable for homework, and on the live page not shown, numbered, counted or followable, the part keeping its heading and mark. The move dialog SHALL say that a chosen part is hidden. A refusal that a hidden part causes SHALL be said, and the page SHALL then show the parts' current `hidden`, keeping what was typed.

#### Scenario: web-content-structure/R31-S1 Select mode cannot tick items of a hidden part
- **GIVEN** a visible part with one item and a hidden part with two items that are not teacher-only
- **WHEN** the teacher enters select mode, and in a second run when every part is hidden
- **THEN** the hidden part's checkboxes are disabled with the reason of a hidden item, "hidden from students", and are not counted in "Selected"
- **AND** in the second run the bar says that nothing can be selected, as for a lesson of hidden items

#### Scenario: web-content-structure/R31-S2 A homework refused for a part hidden meanwhile
- **GIVEN** the homework dialog with a title and a due date typed and items of two parts ticked, one part hidden in another tab
- **WHEN** the create answers 409 `ITEM_TEACHER_ONLY`, in a second run adding to an existing homework does, and in a third the answer is 404
- **THEN** in the first two runs the alert of web-homework R3 gives the reason "The item is hidden from students. Show it, or the part it is in, to students first.", and in the third it reads "The student, the homework or an item is no longer available. Check your choice."
- **AND** in every run the dialog stays open with what was typed, and the parts are read again
- **AND** the part is marked and its items no longer count as ticked, so a further send holds none of them

#### Scenario: web-content-structure/R31-S3 A move into a hidden part with an item of an unfinished homework
- **GIVEN** the move dialog with a chosen part that another tab has hidden since the lesson page read its parts, in `en` and in a second run `ru`
- **WHEN** the move answers 409 `ITEM_IN_HOMEWORK`
- **THEN** the dialog stays with its choice and reads "An item in a homework that is not finished cannot be moved into a hidden part." («Элемент из незавершённого домашнего задания нельзя переместить в скрытую часть.»)
- **AND** the item stays in its part
- **AND** the parts are read again: the answered `hidden` marks that part on the page, and a title that the read answers differently is not taken over

#### Scenario: web-content-structure/R31-S4 The live page keeps the heading of a hidden part only
- **GIVEN** a running live page of a lesson with a visible part, a hidden part with items and a visible empty part
- **WHEN** the page is shown, and in a second run every part is hidden
- **THEN** the hidden part has its heading with the mark "Hidden from students" and no item, no "Bring students here", no "Focus" and no "Nothing in this part yet."
- **AND** the visible parts are as before, the empty one with "Nothing in this part yet." and "Bring students here"
- **AND** in the second run every part is such a heading with its mark

#### Scenario: web-content-structure/R31-S5 Answers of hidden items are not counted but stay in the panel
- **GIVEN** a running live page with a participant who answered an item of a visible part and an item of a hidden part, and in a second run a lesson whose only answerable items are in the hidden part
- **WHEN** in the first run the page is shown, the participant's panel is opened and `answer-saved` names the hidden item, and in the second the page is shown, `state` arrives and 30 s pass
- **THEN** in the first run the counters, the participant's row and the panel's summary count only the items of visible parts, the summary reading the same as the row, and nothing is announced for the hidden item
- **AND** the panel lists the answer of the hidden item under its part's heading, with no number
- **AND** in the second run no read of answers is sent, and there is no item counter, row reading or "Answers" button, as in web-live-lesson/R7-S6

#### Scenario: web-content-structure/R31-S6 Following a part that was hidden meanwhile
- **GIVEN** a running live page whose part «Практика» was hidden in another tab after the load, focus on its "Bring students here"
- **WHEN** the write answers 409 `PART_HIDDEN` and the parts read answers it with `hidden` true and another title
- **THEN** «Практика» keeps its title; the other parts keep their items; «Практика» loses its items and follow buttons, gets the mark and has the alert "This part is hidden from students."
- **AND** focus is on the part's heading, or stays where the teacher moved it meanwhile
- **AND** the next press of a follow button removes the alert as the write is sent
- **AND** in a second run the parts read fails: the page stays as it is and "The change could not be sent. Try again." stands under the button
- **AND** in a third run «Практика» holds the only answerable items and a participant's panel is open: the panel stays with its answers and shows no summary, and `answer-saved` sends no read of answers
- **AND** "Back to students" then puts focus on the "Students" heading, the row having no "Answers" button

#### Scenario: web-content-structure/R31-S7 Focusing an item of a part that was hidden, or an item hidden alone
- **GIVEN** a running live page and "Focus" pressed on an item
- **WHEN** the write answers 409 `ITEM_TEACHER_ONLY` and the parts read answers its part hidden, in a second run not hidden, and in a third fails
- **THEN** the first run shows the state of R31-S6
- **AND** the second shows "That part or item has changed. Reload the page." under the button, as web-live-lesson R10-S8
- **AND** the third keeps the page as it is and shows "The change could not be sent. Try again." under the button

#### Scenario: web-content-structure/R31-S8 The move dialog says that the chosen part is hidden
- **GIVEN** the move dialog with a lesson that has a hidden and a visible part, and in a second run a lesson whose only part is hidden and so chosen by itself, in `en` and in a further run `ru`
- **WHEN** the hidden part is chosen
- **THEN** the "Part" select has the hint "Hidden from students" («Скрыто от учеников»), which describes it
- **AND** with the visible part chosen there is no such hint

## MODIFIED Requirements

### Requirement: R9 The lesson page and the lesson tree

The page SHALL list parts by position under the `h1`. A missing lesson or 404 SHALL give not-found. It SHALL show loading, empty and load-failed states, and "Add part" once loaded. The tree SHALL be in place from 80rem, a drawer from 64rem, else absent. Heads SHALL show counts, actions by the reveal rule, unshown ones keeping space; a hidden part's always shows them. Link state titles and parts SHALL count only for their writer. Select mode (web-homework R1) hides "Add part" and part actions.

#### Scenario: web-content-structure/R9-S1 A lesson title opens the lesson page
- **GIVEN** a logged-in teacher on `/teacher/courses/c1` with the lesson "Greetings" (id `l1`), at 64rem and wider
- **WHEN** the teacher activates the title link "Greetings"
- **THEN** the address is `/teacher/courses/c1/lessons/l1`, the one `h1` reads "Greetings" and has focus
- **AND** the rail item "Courses" has `aria-current="page"` and there is no back button

#### Scenario: web-content-structure/R9-S2 Each part is shown in order with its actions
- **GIVEN** the backend returns, by position, the parts "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3) for the lesson "Greetings", and the items request of each part answers an empty list
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** a list named "Parts" shows the parts in the order returned, each as a heading of level 2 with the part title and the word button "Delete" at the right on the first line, and the word buttons "Rename", "Up", "Down" and "Hide from students" on a second line, wrapping to a next line when they do not fit
- **AND** the accessible names of the buttons are "Rename: ", "Up: ", "Down: ", "Hide from students: " and "Delete: " followed by the part title, and every part shows all five buttons at once because every part is empty (R9-S18)
- **AND** each head shows the count "0 items" beside the title and no badge, each part shows the text "No items yet. Use the button below to add the first one." and then its "Add item" button, and "Add part" is the last element after the last part

#### Scenario: web-content-structure/R9-S3 The title is shown at once and on a deep link
- **GIVEN** the course request, the lessons request and the parts request are held
- **WHEN** the teacher opens the lesson page from the title link "Greetings", and in a second run opens `/teacher/courses/c1/lessons/l1` by typing the address
- **THEN** while held, the `h1` reads "Greetings" in the first run and "Lesson" in the second, and "Loading…" is the only text in the outline, which shows no "Add part" button
- **AND** until the first load (course, lessons and parts) has answered, if the link gave no course title, the tree shows its label "Course" over an empty name line that keeps its height, and with a link title it shows that title
- **AND** once the lesson list answers, the `h1` reads the lesson title in both runs

#### Scenario: web-content-structure/R9-S4 A lesson without parts
- **GIVEN** the backend returns an empty part list
- **WHEN** the teacher opens the lesson page
- **THEN** the outline shows the text "No parts yet. Use the button below to add the first one." (Russian «Частей пока нет. Добавьте первую часть кнопкой ниже.") and then the quiet button "Add part", with no list and no second "Add part" button
- **AND** the tree shows one muted row "No parts yet." under the current lesson

#### Scenario: web-content-structure/R9-S5 A failed load can be retried
- **GIVEN** the parts request fails with a server error, in a second run the lessons request fails with a server error, and in a third run only the course request fails with a server error
- **WHEN** the teacher opens the lesson page, by the title link in one check of each run and by typing the address in another
- **THEN** in the first run the `h1` reads the lesson title and an alert "The parts could not be loaded." with a separate secondary "Try again" button is shown in the outline, with no "Add part" button and no list, and the tree keeps the course name and its controls
- **AND** in the second run the `h1` reads the link state title when opened by the link and "Lesson" when typed, and the same alert with "Try again" is shown in the outline, with no list and no "Add part" button, and the tree shows only the course name and "Hide"
- **AND** in the third run the page is not an error page: the `h1` reads the lesson title, the parts and "Add part" are shown, the tree lists the lessons, and the tree's course name and, at 360 px, the parent line read "Course" in place of the course name
- **AND** after the backend recovers, pressing "Try again" loads the lessons and the parts, shows the list and "Add part", and focus stays on the `h1`, or on "Add part" when focus was on "Try again"
- **AND** in a further run of each of the first two, with the retried requests held, the teacher moves focus from "Try again" to the tree's "Hide" before they answer successfully: the page loads as above and focus stays on "Hide"

#### Scenario: web-content-structure/R9-S6 An unknown or foreign lesson is not found
- **GIVEN** the backend answers the parts request with 404 `NOT_FOUND` for the lesson of another teacher, in a second run the id `not-a-uuid`, in a third run an id missing from a lesson list that loaded, and in a fourth run the course request and the lessons request with 404
- **WHEN** the teacher opens `/teacher/courses/c1/lessons/` followed by that id
- **THEN** in every run the `h1` reads "Lesson", the page shows the message "This lesson could not be found. Go back to the course and pick another lesson." and a link "Go to the course" to `/teacher/courses/c1`, and shows no tree, no "Add part" button and no part list
- **AND** the runs look the same and pressing the link opens the course page and focuses its `h1`

#### Scenario: web-content-structure/R9-S7 The session ends during a request
- **GIVEN** a logged-in teacher
- **WHEN** the lessons request, the parts request, the list request after a move or delete, or a create, rename, move or delete request of a part is answered with 401, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R9-S8 The tree at 80rem and wider lists the lessons and expands them
- **GIVEN** the course "English B1" has the lessons "Greetings" (current), "At the market" and "Past simple", and the parts of "Greetings" are loaded, the lessons list answering counts
- **WHEN** the teacher opens the lesson page at 80rem and wider, and then presses the chevron of "At the market"
- **THEN** the tree shows the muted label "Course" over the course name, the button "Hide" with the sidebar icon on its own line above them, and the lessons in position order, each with a chevron button that has `aria-expanded` and `aria-controls`, and the accessible name "Show parts: " followed by the lesson title
- **AND** "Greetings" is expanded, shown as the current lesson with `aria-current="page"`, with its parts listed under it
- **AND** pressing the chevron of "At the market" requests its parts, shows "Loading…" with `aria-busy="true"` under it until they answer, then lists them, and sets `aria-expanded="true"`; pressing it again collapses it
- **AND** each lesson row has the count line of web-content-structure/R21 (the tree's "Add lesson" button below the lessons is R20)

#### Scenario: web-content-structure/R9-S9 The tree shows loading and error states per lesson
- **GIVEN** the parts request of "At the market" is held, in a second run fails with a server error, and in a third run the lesson has no parts
- **WHEN** the teacher expands "At the market" in the tree
- **THEN** in the first run the muted text "Loading…" with `aria-busy="true"` replaces its list, and the rest of the tree stays usable
- **AND** in the second run a compact alert "The parts could not be loaded." with a "Try again" button is shown under that lesson only, and pressing it loads the parts
- **AND** in the third run one muted row "No parts yet." is shown under it, and in every run the tree is never disabled as a whole

#### Scenario: web-content-structure/R9-S10 "Hide" collapses the tree and "Show lessons" brings it back
- **GIVEN** the lesson page at 80rem and wider
- **WHEN** the teacher presses "Hide", and then presses "Show lessons"
- **THEN** after "Hide" the tree is gone, the button "Show lessons" with the sidebar icon is shown above the lesson title, and focus is on "Show lessons"
- **AND** after "Show lessons" the tree is shown again with the current lesson expanded and focus is on the current lesson's link
- **AND** the Hide state belongs to the page: after "Hide", leaving to the course page and opening a lesson again shows the tree

#### Scenario: web-content-structure/R9-S11 Between 64rem and 80rem the tree is a drawer
- **GIVEN** the lesson page at 1024 CSS px
- **WHEN** the teacher presses "Show lessons", and then closes the drawer in each of four runs: with Escape, with a click on the backdrop, with its close icon button named "Close the lessons", and by picking a part of the current lesson
- **THEN** the drawer is a modal `<dialog>` named "Lessons" of the tree's width over a backdrop, the page behind it is inert, and opening it puts focus on the current lesson's link
- **AND** in every run the drawer closes and focus returns to "Show lessons"
- **AND** picking a part of the current lesson closes the drawer, the outline scrolls so that the part's head is visible, and focus is on "Show lessons" (D5: the focus target of a drawer pick)
- **AND** picking another lesson in the drawer opens that lesson's page, the drawer is closed, and the new page's `h1` has focus
- **AND** picking a part of another lesson in the drawer follows R9-S12, with the drawer closed

#### Scenario: web-content-structure/R9-S12 Picking a part scrolls the outline to it and focuses its head
- **GIVEN** the lesson "Greetings" with twelve parts, at 80rem and wider, and the tree shows all of them
- **WHEN** the teacher activates the tree row "Quiz", the eleventh part
- **THEN** the outline scrolls so that the head of "Quiz" is visible and focus is on that heading, and the pick marks no part by itself: no bar or `aria-current` marks "Quiz", and the current-part marker follows only the selected item (R19)
- **AND** activating a part row of another lesson opens that lesson's page, and once its parts have loaded the outline scrolls to that part and focuses its heading
- **AND** when the part is not in the loaded list (deleted meanwhile) focus is on the `h1` and no message is shown, and the router state is cleared after use so Back or a reload does not scroll again

#### Scenario: web-content-structure/R9-S13 On phones there is no tree and the back button leads to the course
- **GIVEN** a logged-in teacher on the lesson page at 360 CSS px
- **WHEN** the page is shown, and the teacher activates the back button
- **THEN** the title bar shows a back button named "Back: English B1", the muted parent line "English B1" (or "Course" while the course name is not loaded) and the `h1` with the lesson title, which wraps; there is no tree, no "Hide" and no "Show lessons", and the fixed tab bar's "Courses" item has `aria-current="page"`
- **AND** the back button opens `/teacher/courses/c1`, whose `h1` takes focus

#### Scenario: web-content-structure/R9-S14 The page fits a 360 px screen in both languages
- **GIVEN** a part with a 200-letter Cyrillic title without spaces and a part with a short title, and the UI language is `en` in one run and `ru` in another
- **WHEN** the teacher opens the lesson page at 360 CSS px
- **THEN** the page has no horizontal scroll, the long title wraps and is never truncated, "Delete" stays at the right of the first line, and "Rename", "Up", "Down" and "Hide from students" are on the next line, wrapping to a second line when they do not fit
- **AND** "Add part" fills the row height under the last part and the last element is not hidden by the fixed tab bar

#### Scenario: web-content-structure/R9-S15 The page reads in Russian and works by keyboard
- **GIVEN** the UI language is `ru`, the course "Английский B1" with the lessons "Приветствия" and "На рынке" and the parts "Лексика" and "Диалоги"
- **WHEN** the teacher opens the lesson page at 80rem and wider, and tabs from the top of the page
- **THEN** the list is named «Части», the buttons read «Добавить часть», «Переименовать», «Вверх», «Вниз», «Скрыть от учеников» and «Удалить» with the accessible names «Переименовать: », «Вверх: », «Вниз: », «Скрыть от учеников: » and «Удалить: » and the part title, the empty text reads «Частей пока нет. Добавьте первую часть кнопкой ниже.», each part reads «0 элементов», «Элементов пока нет. Добавьте первый элемент кнопкой ниже.» and «Добавить элемент», the load error reads «Не удалось загрузить части.» and the not-found text reads «Урок не найден. Вернитесь к курсу и выберите другой урок.» with the link «К курсу»
- **AND** the tree reads «Курс», «Скрыть», «Показать уроки», «Закрыть список уроков», «Загрузка…» and «Частей пока нет.», each chevron is named «Показать части: » and the lesson title, the drawer is named «Уроки», and no text is English
- **AND** the tab order is the skip link, the rail item, the tree (its "Hide" button, then each lesson's chevron and link and the part links of an expanded lesson, then "Add lesson" (R20)), then the outline head's "Rename" (R20), then its "Preview" (web-content-items/R21), then its "Select" (web-homework R1), then its "Import from a file" (web-import R1), then its "Start live lesson" (web-live-lesson R1), then the outline, where each part's buttons come in the visual order "Delete", "Rename", "Up", "Down", «Скрыть от учеников» (the name heading is not a tab stop), then that part's "Add item" and then the next part, and after the last part "Add part", with a disabled button skipped
- **AND** at 200% browser zoom the page has no horizontal scroll and no control or text is clipped

#### Scenario: web-content-structure/R9-S16 A revealed part head shows both action lines
- **GIVEN** the lesson "Greetings" with the parts "Vocabulary" (three items, the second selected) and "Dialogues" (two items, none selected), at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** the head of "Vocabulary" has a name line with the `h2` "Vocabulary", the muted count "3 items" beside it and the word button "Delete" at the right on that line's baseline, `--space-inline` apart, and a second line with "Rename", "Up", "Down" and "Hide from students", wrapping to a next line when they do not fit, `--space-adjacent` apart and `--space-adjacent` below the name line
- **AND** the tab order inside the head is "Delete", "Rename", "Up", "Down", "Hide from students" and their names are "Delete: ", "Rename: ", "Up: ", "Down: " and "Hide from students: " followed by the part title

#### Scenario: web-content-structure/R9-S17 A part head that is not revealed shows only its name and count
- **GIVEN** the same lesson, and the head of "Dialogues" with items, no selected item in it, no keyboard focus in it and not the part of the last action
- **WHEN** the lesson page is shown at 80rem and wider
- **THEN** the head of "Dialogues" shows the name line with the `h2` and the count "2 items"; "Delete" and the second line are not visible, and each keeps its space
- **AND** the five buttons are not visible, not in the accessibility tree, not in the tab order and cannot be pressed: a press where one of them would be opens nothing and sends no request
- **AND** the head is as tall, and its rows are at the same place, as when it shows its actions

#### Scenario: web-content-structure/R9-S18 An empty part always shows its actions
- **GIVEN** a part whose items have loaded and are none, with no item selected, no keyboard focus in it and not the part of the last action, at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** its head shows both lines as in R9-S16, with the count "0 items", and it stays so while another part is selected, focused or acted on
- **AND** it does not count towards the three parts of R9-S29

#### Scenario: web-content-structure/R9-S19 A part whose items are loading shows its actions
- **GIVEN** the items request of a part is held, with no selected item, focus or action in it, at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** its head shows both lines as in R9-S16 without the count, and the body shows "Loading…"
- **AND** once the items answer with items, the head follows the reveal rule (R9-S17) and with none it stays as R9-S18

#### Scenario: web-content-structure/R9-S20 A part whose items failed to load shows its actions
- **GIVEN** the items request of a part fails with a server error, with no selected item, focus or action in it, at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** its head shows both lines as in R9-S16 without the count, and the body shows the alert with "Try again"
- **AND** after "Try again" succeeds with items, the head follows the reveal rule

#### Scenario: web-content-structure/R9-S21 On phones every part head shows its actions
- **GIVEN** three parts with items, none selected, at 360 CSS px, and in a second run the UI language `ru` with a 200-letter Cyrillic part title
- **WHEN** the outline is shown
- **THEN** every head shows the name line with "Delete" at the right of the first line and the second line with "Rename", "Up", "Down" and "Hide from students", wrapping to a second line when they do not fit, and the count beside the name
- **AND** the heads never change with selection, focus or action (the editor is another view), and the page has no horizontal scroll
- **AND** every head keeps its height and place, and each enabled button of every head is reached by Tab and activates on a tap

#### Scenario: web-content-structure/R9-S22 The part holding the selected item shows its actions
- **GIVEN** three parts with items and no item selected, at 80rem and wider, with the heads of all three hidden (R9-S17)
- **WHEN** the teacher selects an item of the second part, and then an item of the third part
- **THEN** after the first selection the head of the second part shows both lines and the other two stay hidden
- **AND** after the second selection the head of the third part shows both lines and the head of the second part is hidden again, unless another source holds it
- **AND** when the selected item is deleted (selection cleared), its part stays revealed as the part of the last action (R9-S25)

#### Scenario: web-content-structure/R9-S23 The part holding keyboard focus shows its actions
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider, and focus on the "Add item" of the first part
- **WHEN** the teacher presses Tab, so that focus enters the first row of the second part, and then presses Shift+Tab
- **THEN** when focus enters the row by keyboard the head of the second part shows both lines, and Shift+Tab reaches its "Hide from students", then "Down", "Up", "Rename" and "Delete" in turn; the heading is not a tab stop
- **AND** when focus leaves the second part its head is hidden again, unless another source holds it

#### Scenario: web-content-structure/R9-S24 The part of an added item shows its actions
- **GIVEN** three parts with items, the heads hidden, no item selected
- **WHEN** the teacher adds an item to the first part with the picker (web-content-items/R2-S14)
- **THEN** the head of the first part shows both lines (the new item is selected and it is the part of the last action), and the other heads stay hidden

#### Scenario: web-content-structure/R9-S25 The part of a moved or deleted item shows its actions
- **GIVEN** three parts with items, the heads hidden, the first part's item selected
- **WHEN** the teacher moves that item with "Up" or "Down", and in a second run deletes it and nothing is selected afterwards
- **THEN** in both runs the first part's head stays shown as the part of the last action until another action is done in another part; the delete makes the part the part of the last action even though the selection is cleared

#### Scenario: web-content-structure/R9-S26 The part of a renamed or moved part shows its actions
- **GIVEN** three parts with items, no item selected, the heads hidden except the one of the part holding the focus
- **WHEN** the teacher renames a part through the dialog, and in a second run moves it with "Up" or "Down"
- **THEN** in both runs that part's head stays shown with focus on the pressed button or its "Rename", and when focus later moves away the head stays shown as the part of the last action

#### Scenario: web-content-structure/R9-S27 The next action in another part replaces the part of the last action
- **GIVEN** the first part shown as the part of the last action and nothing selected or focused in it
- **WHEN** the teacher adds an item to the second part
- **THEN** the head of the second part is shown (last action and selected), and the head of the first part is hidden again
- **AND** every part head, and every row and "Add item" above the new item, stays within 1 CSS px of where it was, and the window scroll does not change

#### Scenario: web-content-structure/R9-S28 A mouse down never adds an action line
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider
- **WHEN** the teacher presses the mouse button down on a row of the second part and holds it, and on release; in a further run the head of the first part is shown only by keyboard focus on its row when the button goes down
- **THEN** while the button is down the head of the second part stays hidden and no part head or row moves
- **AND** on release the click selects the item and the head is shown by the selection (R9-S22), not by the mouse down
- **AND** a mouse down on a part's name heading or on blank space adds no action line either
- **AND** in the further run the first part's head stays shown while the button is down, although focus has left it, and is hidden after the click, with no part head or row moving

#### Scenario: web-content-structure/R9-S29 At most three parts show their actions
- **GIVEN** five parts with items at 80rem and wider: an item selected in the first, keyboard focus in the second, the last action done in the third, and a sixth part that is empty
- **WHEN** the lesson page is shown
- **THEN** the heads of the first, second and third parts show both lines, the heads of the fourth and fifth are hidden, and the empty sixth part shows its actions too (R9-S18)
- **AND** when the three sources name only two parts, only those two show

#### Scenario: web-content-structure/R9-S30 Choosing a row keeps it under the pointer when action lines go
- **GIVEN** the outline scrolled so that a row of the third part is under the pointer, the head of the first part shown by an earlier selection (its action lines visible above the row)
- **WHEN** the teacher clicks that row, which selects it and hides the first part's lines, and in a second run focuses the row by Tab and presses Enter, and in a third run Space
- **THEN** in every run the first part's lines are hidden, the third part's are shown, and the row's top edge stays within 1 CSS px of where it was before the activation, at every frame
- **AND** no part head and no row moves, and the window scroll does not change

#### Scenario: web-content-structure/R9-S31 Choosing a row keeps it under the pointer when its own part's lines appear
- **GIVEN** the head of the third part hidden and a row of that part under the pointer
- **WHEN** the teacher clicks that row, which reveals the part's two action lines above it
- **THEN** the row's top edge stays within 1 CSS px of where it was before the click, at every frame
- **AND** no part head and no row moves, and the window scroll does not change
- **AND** Enter and Space are not run here: a keyboard focus on the row has already revealed the head (R9-S32), so they are covered by R9-S30

#### Scenario: web-content-structure/R9-S32 Tabbing into a hidden part keeps the focused row in view
- **GIVEN** the head of a part hidden and focus on the last control of the part above it
- **WHEN** the teacher presses Tab into the part's first row, which reveals its head above the row
- **THEN** the row's top edge is within 1 CSS px of where it was, at every frame, so the focused row does not jump down
- **AND** no part head and no row moves, and the window scroll does not change

#### Scenario: web-content-structure/R9-S33 Tab order across parts skips hidden actions
- **GIVEN** three parts with items, the second selected, the others hidden, and the first part's last row focused
- **WHEN** the teacher presses Tab repeatedly
- **THEN** focus goes from the first part's "Add item" to the second part's "Delete", "Rename", "Up", "Down", "Hide from students", its rows (the second skip link "Go to the item editor" right after the selected row of the second part, web-content-items/R14), its "Add item", then the third part's first row (its head is hidden until focus enters it, R9-S23), its remaining rows, its "Add item", "Add part" and then the editor pane's controls

#### Scenario: web-content-structure/R9-S34 A rename dialog opened from a head revealed only by keyboard focus keeps the head
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider, and a part's head revealed only by keyboard focus (Tab into its first row, then Shift+Tab to "Rename")
- **WHEN** the teacher presses Enter on "Rename", so the modal dialog opens and focus moves into it, and then presses "Cancel", and in a second run Escape
- **THEN** the head stays rendered while the dialog is open, because the part is the part of the last action from the moment the dialog opens
- **AND** in both runs the dialog closes and focus returns to that part's "Rename", which still exists

#### Scenario: web-content-structure/R9-S35 A delete dialog opened from a head revealed only by keyboard focus keeps the head
- **GIVEN** the state of R9-S34 with the focus on the part's "Delete"
- **WHEN** the teacher presses Enter, so the dialog opens, and then activates "Keep part", and in a second run presses Escape
- **THEN** the head stays rendered while the dialog is open and in both runs focus returns to that part's "Delete", which still exists (web-content-structure/R12-S2)

#### Scenario: web-content-structure/R9-S36 A part moved by keyboard from a head revealed only by keyboard focus keeps the head
- **GIVEN** the state of R9-S34 with focus on the part's "Down"
- **WHEN** the teacher presses Enter
- **THEN** the part is the part of the last action from the press, before the request, so the head stays rendered while the request runs and after it, and focus stays on the pressed button (web-content-structure/R11-S8)
- **AND** once focus moves to another part the head stays shown until an action is done in another part (R9-S27)

#### Scenario: web-content-structure/R9-S37 Tab out of a revealed part keeps the focused row where it was
- **GIVEN** three parts with items, the heads hidden, the second part's head revealed only by keyboard focus on its "Add item"
- **WHEN** the teacher presses Tab, so focus enters the third part's first row, which hides the lines of the second part above it, and in a second run presses Shift+Tab back
- **THEN** in both runs the focused control's top edge is within 1 CSS px of where it was before the key, at every frame
- **AND** no part head and no row moves, and the window scroll does not change

#### Scenario: web-content-structure/R9-S38 At the end of the document the compensation is limited by the scroll range
- **GIVEN** the window scrolled to the end of the document with a row of the last part, whose head is hidden, under the pointer, and the head of an earlier part shown; in a second run the window scrolled to 0 and a row under the pointer in a part whose head is hidden
- **WHEN** the teacher clicks the row, so that one part's lines are hidden and its own part's lines are shown
- **THEN** in both runs the row's top edge stays within 1 CSS px of where it was, no part head and no row moves, and the window scroll does not change
- **AND** the row stays in view and keeps its focus, and no error is shown

#### Scenario: web-content-structure/R9-S39 The tree and the rail item follow the width
- **GIVEN** the lesson page at 80rem and wider, in a second run between 64rem and 80rem and in a third run below 64rem
- **WHEN** the page is shown
- **THEN** the tree is in place from 80rem, is a drawer from 64rem (R9-S11) and is absent below it, where the title bar's back button leads to the course (R9-S13)
- **AND** the rail item "Courses" stays current (`aria-current="page"`) in every run

#### Scenario: web-content-structure/R9-S40 A pointer press on a head revealed only by keyboard focus keeps the head
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider, and the head of the second part revealed only by keyboard focus (Tab into its first row), in every browser, also where a clicked button takes no focus (Safari)
- **WHEN** the teacher moves the pointer to that head's "Rename" and clicks it, and in further runs clicks its "Delete" and its "Down"
- **THEN** in every run the head stays rendered while the mouse button is down and the click activates the pressed button: "Rename" opens the rename dialog, "Delete" opens the delete dialog and "Down" moves the part
- **AND** no part head and no row moves from the press to the click
- **AND** from then on the head is held as the part of the last action, as in R9-S34 to R9-S36
- **AND** in a further run the head of a part whose items are loading (R9-S19), with no focus or selection in it, has its "Delete" pressed and the items answer with items before the release: the head stays shown while the button is down, "Delete" does not move, and the click opens the delete dialog

#### Scenario: web-content-structure/R9-S41 A pointer press on a keyboard-revealed head lands while another part's head goes at the top of the page
- **GIVEN** three short parts with items at 64rem and wider (1280 CSS px) that fit the viewport, so the page is at the top and cannot scroll, no item selected, the first part renamed through its dialog so that its head is shown as the part of the last action (R9-S26), and the head of the second part revealed only by keyboard focus (Tab into its first row)
- **WHEN** the teacher moves the pointer to the second part's "Rename" and clicks it, and in further runs clicks its "Delete" and its "Down"
- **THEN** in every run the pressed button stays under the pointer while the mouse button is down, no part head or row moves, the window stays at the top, the first part's head stays shown until the click, and the click activates the pressed button: "Rename" opens the rename dialog, "Delete" opens the delete dialog and "Down" moves the part
- **AND** once the click has landed the second part is the part of the last action and the head of the first part is hidden again, as in R9-S27

#### Scenario: web-content-structure/R9-S42 Titles written for another account are not shown
- **GIVEN** teacher B is logged in in a tab whose history entry `/teacher/courses/c1/lessons/l1` holds the link state with the titles "Greetings" and "English B1" written while teacher A was logged in, in a second run link state with those titles and no user id, and the course, lessons and parts requests are held
- **WHEN** teacher B goes Back to that entry, with the tree shown
- **THEN** while held, in both runs, the `h1` reads "Lesson", the tree shows its label "Course" over an empty name line, and neither "Greetings" nor "English B1" is on the page
- **AND** once the requests answer 404 `NOT_FOUND` the page shows the not-found state of R9-S6
- **AND** for teacher A, going Back to the entry A wrote, or reloading it, shows "Greetings" in the `h1` and "English B1" in the tree while held, also after the page has rewritten that entry (R9-S12, a lesson rename)
- **AND** an entry teacher A's page wrote when A opened another lesson from the tree, and one written by an item push below 64rem, still give teacher A the lesson title in the `h1` and "English B1" as the course name (in the tree, below 64rem on the title bar's parent line) while held
- **AND** in a third run the entry is for teacher B's own lesson, holds a part to pick and another course title, and has no user id: once loaded no part is picked from it, and after teacher B renames the lesson the link state the page writes holds teacher B's id and the new title, and neither that course title nor that part

#### Scenario: web-content-structure/R9-S43 The not-found state closes an open item dialog
- **GIVEN** the lesson page at 80rem and wider with an item selected, the parts list alert "The parts could not be loaded." shown (R12-S8), its "Try again" pressed and the parts request held, and the item delete dialog then opened from the editor head; in a second run, the item having unsaved changes, the "Discard changes?" dialog opened instead by pressing another row
- **WHEN** the held parts request answers 404 `NOT_FOUND`
- **THEN** in both runs the dialog closes, the page shows the not-found state of R9-S6 and focus is on its `h1`, never on `<body>`
- **AND** no `DELETE` is sent
- **AND** in the second run, after the dialog has closed, a rail link leaves the page with no dialog, and a reload raises no browser prompt
- **AND** in a third run "Delete item" is confirmed before the parts answer and the `DELETE` held: the 404 closes the dialog likewise, and the `DELETE` then answering 204 changes nothing, with no "Item deleted." announced

#### Scenario: web-content-structure/R9-S44 Item and part answers that arrive after the not-found state change nothing
- **GIVEN** the lesson page at 80rem and wider with the item B selected, the parts list alert "The parts could not be loaded." shown (R12-S8), its "Try again" pressed and the parts request held, "Theory" then picked in a part's picker and the create held, and the parts request then answered 404 `NOT_FOUND`, so the not-found state of R9-S6 is shown with focus on its `h1`
- **WHEN** the teacher moves focus to the link "Go to the course" and the create then answers 201
- **THEN** the not-found state stays, "Item added." is not announced, the address is the same as before the answer, no request is sent and focus stays on that link
- **AND** in a further run below 64rem the late create adds no history entry
- **AND** in further runs the held request is instead the first Save of a draft answered 201, a Save of B answered 200 or 409 `VERSION_CONFLICT`, or a create answered 404 `NOT_FOUND`: no "Item added." or "Changes saved." is announced, the address stays (`?item=new` for the draft), no request is sent (no items list after the 409, no parts list after the 404) and focus stays on that link
- **AND** in further runs it is a move of B answered 200 or 404 `NOT_FOUND`, or answered 200 before the 404 of the parts request with the items list request after it held: no move is announced, focus stays on that link and, in the runs where the move answers after the not-found state shows, `?item` stays and no request is sent
- **AND** in further runs it is, on the part that holds B, the delete answered 204 or 404 `NOT_FOUND`, the rename answered 200 or 404 `NOT_FOUND`, or the move answered 200 or 404 `NOT_FOUND`, or it is the create of a part answered 201, each held when the parts request answers 404: nothing is announced, the address and `?item` stay, no request is sent and focus stays on that link

#### Scenario: web-content-structure/R9-S45 Selecting an item and moving focus move nothing in the outline
- **GIVEN** three parts with items, one part title long enough to wrap, no item selected, the window tall enough for the whole outline, in the UI language `en` and in a second run `ru`, each at 80rem and wider and at 64rem (1024 CSS px)
- **WHEN** the teacher clicks a row of the second part, then a row of the third, then Tabs into the first part, chooses its row with Enter and in a further run with Space, and then Tabs out of the parts
- **THEN** after every step each part head, row, "Add item" and "Add part" has the top edge and height it had at the start (within 1 CSS px)
- **AND** the window scroll does not change

#### Scenario: web-content-structure/R9-S46 A press below a head shown by keyboard focus lands its click
- **GIVEN** three parts with items at 80rem and wider, no item selected, the page at scroll 0, and the head of the second part shown only by keyboard focus on its first row
- **WHEN** the teacher presses the mouse button on a row of the third part and releases it, and in a further run on the "Add item" of the third part
- **THEN** while the button is down no part head or row moves and the pressed control stays under the pointer
- **AND** the click lands: in the first run `?item` names the pressed row, in the further run the item type picker of that part opens

#### Scenario: web-content-structure/R9-S47 A press the page ignores keeps the head of the pressed button
- **GIVEN** three parts with items at 80rem and wider, "Down" pressed on the first part with the position request held, and then the head of the third part shown only by keyboard focus on its first row
- **WHEN** the teacher clicks that head's "Rename" with the mouse, in a browser that gives a clicked button focus
- **THEN** no dialog opens and no request is sent, the head stays shown and focus is on the pressed "Rename", not on the page body
- **AND** a head whose own button has focus stays shown, with or without a focus ring; once focus leaves it the head is hidden, since the ignored press marked no part as the last action
- **AND** in a browser where a clicked button takes no focus (Safari) the click leaves focus on no control and the head is hidden, and no part head or row moves and the window scroll does not change

#### Scenario: web-content-structure/R9-S48 A press that brings no click holds nothing
- **GIVEN** three parts with items at 80rem and wider, no item selected, and the head of the second part shown only by keyboard focus on its first row
- **WHEN** on a row of the third part, one per run, the teacher presses and releases the right button or the middle button; presses the primary button, moves the pointer away and releases it outside the row, or outside the window; or presses and the browser cancels the press or opens the context menu (Ctrl+click on macOS, a touch long press)
- **THEN** in the right and middle button runs the press holds nothing: also while the button is down, no head is shown where the press takes focus off the second part's row (Chromium focuses the pressed row with no ring, Safari drops focus), and the second part's head alone is shown where the browser leaves focus on that row
- **AND** in the other runs, within 1 second of the release, cancel or menu and with no further click or key, no head is shown where focus has left the second part's row (a mouse press in Chromium and Safari), and the second part's head alone is shown where focus is still on that row (a cancel or menu that moved no focus)
- **AND** in every run no item is chosen, no dialog opens, no request is sent and no part head or row moves

#### Scenario: web-content-structure/R9-S49 Choosing a row below a discarded draft row keeps it in place
- **GIVEN** three parts with items at 80rem and wider, an untouched "Gap fill" draft open as the last row of the first part, and the outline scrolled so that a row of the third part is under the pointer, with room to scroll up and down
- **WHEN** the teacher clicks that row, and in further runs focuses it by Tab and presses Enter or Space
- **THEN** in every run no dialog opens, the draft and its row go, the chosen row is selected and keeps focus, and its top edge stays within 1 CSS px of where it was, at every frame
- **AND** in further runs with the window at scroll 0, and at the end of the document, the window scroll is adjusted as far as the document allows, the row moves by the remaining shortfall at most, stays in view and keeps its focus, and no error is shown

#### Scenario: web-content-structure/R9-S50 Part actions are reachable by touch and by keyboard from 64rem
- **GIVEN** three parts with items, the heads hidden, no item selected, on a touch screen at 80rem and wider and in a second run at 64rem (1024 CSS px), and in a third run with a keyboard only
- **WHEN** on touch the teacher taps a row of the second part and then that head's "Rename", closes the dialog and taps "Delete"; by keyboard Tabs into the first row of the third part, presses Shift+Tab up to "Rename" and presses Enter
- **THEN** on touch the tap on the row shows that head's actions, and each tap on an action opens that part's dialog
- **AND** by keyboard Shift+Tab reaches "Hide from students", "Down" unless disabled, "Up" and "Rename" in turn, Enter opens the rename dialog, and focus returns to "Rename" when it closes

### Requirement: R20 Add a lesson from the tree and rename it from the head

The tree SHALL show a quiet "Add lesson" below loaded lessons, opening the R6 create dialog. Once the page loads, quiet "Rename" under the `h1` SHALL open the R6 rename dialog; select mode (web-homework R1) hides it. The page's quiet button groups and "Assign student" SHALL be shifted: label or glyph on the content edge from 64rem, nearer it below, in the tree on the chevrons' centre line (S1, S12, S13). A 404 on either dialog's request SHALL show lesson not-found. Phones have no "Add lesson".

#### Scenario: web-content-structure/R20-S1 "Add lesson" sits below the lessons in the tree
- **GIVEN** the course "English B1" with the lessons "Greetings" (current, expanded with its parts), "At the market" and "Past simple", at 80rem and wider
- **WHEN** the lesson page has loaded
- **THEN** the tree shows, after the last lesson row and after any parts listed under it, one quiet button with the plus icon and the word "Add lesson", named "Add lesson"
- **AND** it does not touch the last lesson row: the tree's `--space-group` gap separates them
- **AND** it is inside the tree's navigation landmark "Lessons", and the page has no other "Add lesson" button
- **AND** the tree's "Hide" and "Add lesson" have no fill, and the centres of their icons are on the centre line of the lesson chevrons (within 1 CSS px), with a fine pointer and on touch, so their boxes start 4 CSS px left of the tree's content edge with a fine pointer and 2 CSS px right of it on touch (within 1 CSS px)
- **AND** with a fine pointer the left edge of the label "Add lesson" is within 3 CSS px of the left edge of the lesson names

#### Scenario: web-content-structure/R20-S2 "Add lesson" waits for the lessons
- **GIVEN** the lessons request is held, and in a second run it fails with a server error
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** in both runs the tree shows no "Add lesson" button
- **AND** once the lessons are loaded, by the answer in the first run or by "Try again" in the second, "Add lesson" appears below the lessons

#### Scenario: web-content-structure/R20-S3 "Add lesson" opens the create dialog
- **GIVEN** the lesson page with its lessons loaded, at 80rem and wider
- **WHEN** the teacher presses "Add lesson" in the tree, and in a second run presses it twice quickly
- **THEN** one dialog titled "Add a lesson" opens with one empty Title field and the buttons Cancel and "Create lesson", and focus is on Title (as R6-S1)

#### Scenario: web-content-structure/R20-S4 A lesson created from the tree appears last and the page stays
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=v2`, an item of "Vocabulary" selected and marked in the tree (R19), the tree listing "Greetings" and "At the market", and the backend answering `POST /api/teacher/courses/c1/lessons` with 201 and the lesson "Past simple" at position 3
- **WHEN** the teacher presses "Add lesson", enters "Past simple" and presses "Create lesson"
- **THEN** the request body holds only `title` "Past simple", the dialog closes, and the tree shows "Past simple" as the last lesson row, placed by the `position` the response returned, collapsed (its chevron has `aria-expanded="false"`), with its link
- **AND** the page stays on the open lesson: the address, the `h1`, the outline, the selected item, the editor pane and the marker on "Vocabulary" are unchanged
- **AND** while the dialog is open the page's hidden status region (`role="status"`) is in the page and empty, also on the first create of the visit with no earlier item action; after the create it reads "Lesson “Past simple” added.", and focus is on the "Add lesson" button
- **AND** in a further run a second create titled "Past simple" again (titles may repeat, R6-S5) empties the region when its dialog opens, and after that create the region reads "Lesson “Past simple” added." again
- **AND** with the UI language `ru` the status reads «Урок «Прошедшее время» добавлен.» for the title «Прошедшее время»

#### Scenario: web-content-structure/R20-S5 Cancel and Escape close the create dialog without a request
- **GIVEN** the create dialog opened from the tree with a title typed
- **WHEN** the teacher presses Cancel, and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the tree is unchanged, and focus is on the tree's "Add lesson"

#### Scenario: web-content-structure/R20-S6 Create errors stay in the dialog as on the course page
- **GIVEN** the create request answered with 400 `VALIDATION_FAILED` and the title codes `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT` one per run, in another run 409 `LESSON_LIMIT_REACHED`, and in another run 500
- **WHEN** the teacher presses "Create lesson" in the dialog opened from the tree
- **THEN** the field-code runs show the translated message under Title with the field marked invalid and focus on it (as R6-S4), the limit run shows the banner "You have reached the lesson limit." (as R6-S6), and the 500 run shows the generic error banner (as R6-S7)
- **AND** in every run the dialog stays open with the entered title, and the tree and the page are unchanged

#### Scenario: web-content-structure/R20-S7 The create dialog is locked while the request runs
- **GIVEN** the create request is held
- **WHEN** the teacher presses "Create lesson", and presses it again
- **THEN** only one request is sent, the submit button is disabled, reads "Creating…", has `aria-busy="true"` and keeps its width, Cancel and the close control are disabled, and Escape does not close the dialog (as R6-S8)

#### Scenario: web-content-structure/R20-S8 A create answered 404 shows the lesson not-found state
- **GIVEN** the backend answers the create request with 404 `NOT_FOUND` (the course was deleted elsewhere)
- **WHEN** the teacher presses "Create lesson" in the dialog opened from the tree
- **THEN** the dialog closes, the page shows the lesson not-found state of R9-S6 with the link "Go to the course", there is no tree, and focus is on its `h1`

#### Scenario: web-content-structure/R20-S9 "Add lesson" in the drawer stacks the dialog over the drawer
- **GIVEN** the lesson page at 1024 CSS px and the drawer opened with "Show lessons"
- **WHEN** the teacher presses the drawer's "Add lesson", and then creates the lesson "Past simple", and in further runs closes the dialog with Cancel and with Escape
- **THEN** the create dialog opens over the open drawer with focus on Title
- **AND** after the create the dialog closes, the drawer stays open and lists "Past simple" last, and focus is on the drawer's "Add lesson"
- **AND** the status "Lesson “Past simple” added." is shown by a status region inside the drawer (`role="status"`, visually hidden), which is in the drawer and empty from the moment the drawer opens, because the page behind the drawer is inert (R9-S11); a second create with the same title from the same open drawer empties it when its dialog opens and then shows the status again
- **AND** after Cancel or one Escape the dialog closes, the drawer stays open, and focus is on the drawer's "Add lesson"; a further Escape closes the drawer and focus returns to "Show lessons" (R9-S11)

#### Scenario: web-content-structure/R20-S10 Focus never falls to the body when the drawer's "Add lesson" is gone
- **GIVEN** the create dialog opened from the drawer at 1024 CSS px
- **WHEN** the window widens to 1280 CSS px while the dialog is open, so the drawer is gone and the tree is in place, and the teacher then creates the lesson "Past simple", and in a second run presses Cancel
- **THEN** in both runs focus is on the in-place tree's "Add lesson", never on `<body>`
- **AND** when the tree is hidden at that width (an earlier "Hide"), focus is on "Show lessons"
- **AND** in a further run, where the window widens to 1280 CSS px and narrows back to 1024 CSS px while the dialog is open, so the drawer is closed and not reopened, focus is on "Show lessons" after the create and after Cancel
- **AND** after every create in this scenario the page's hidden status region (`role="status"`) reads "Lesson “Past simple” added.", and no drawer status region is in the page
- **AND** below 64rem focus goes to the `h1` (R20-S26); for the in-place "Add lesson" and the head's "Rename" gone under their dialogs see R20-S28 and R20-S27

#### Scenario: web-content-structure/R20-S11 Phones have no "Add lesson"
- **GIVEN** the lesson page at 360 CSS px with its lessons loaded, in the outline view and in a second run in the editor view
- **WHEN** the page is shown
- **THEN** in both runs the page has no tree and no button named "Add lesson"

#### Scenario: web-content-structure/R20-S12 "Rename" sits under the lesson title from 64rem
- **GIVEN** the lesson "Greetings" loaded, at 80rem and wider, and in a second run at 1024 CSS px
- **WHEN** the page is shown
- **THEN** in both runs the outline head shows, on its own row under the `h1`, the quiet button with the pencil icon and the word "Rename", named "Rename: Greetings"
- **AND** it does not touch the `h1`; the row wraps, with `--space-button-gap` between buttons, and the head link "Preview" (web-content-items/R21) stands on its right
- **AND** at 1024 CSS px "Show lessons" and the course line stay above the `h1`, as today
- **AND** the pencil icon's box starts `--button-icon-inset` left of the `h1`'s left edge, so the drawn icon is on that edge (within 1 CSS px)
- **AND** the outline's other quiet button groups start on the same edge: the icons of "Show lessons" (at 1024 CSS px), "Add item" and "Add part" measured as the pencil, and the label of the first head action of each part on the left edge of the part's name (within 1 CSS px)
- **AND** in a further run on the course screen at 80rem and wider, the icon of "Assign student" is on the left edge of the "Students" heading, measured the same way

#### Scenario: web-content-structure/R20-S13 On phones "Rename" sits under the title bar in the outline view only
- **GIVEN** the lesson "Greetings" loaded, at 360 CSS px
- **WHEN** the outline view is shown, and in a second run the editor view (`?item` naming an item)
- **THEN** in the outline view the first row under the title bar, before any banner and the parts, holds the quiet button with the pencil icon and the word "Rename", named "Rename: Greetings", with its label shown (never icon-only)
- **AND** in the editor view there is no "Rename" button for the lesson
- **AND** in the outline view the boxes of "Rename", of the first head action of each part, of "Add item" and of "Add part" start `--space-inline` left of the edge of the outline's `--space-group` gutter (within 1 CSS px), and so does "Assign student" on the course screen
- **AND** each of them, focused by keyboard, has its whole focus ring inside the viewport, and the page has no horizontal scroll

#### Scenario: web-content-structure/R20-S14 "Rename" waits for the page, keeps its row on a load error and is absent on not-found
- **GIVEN** the course, lessons and parts requests held, in a second run the parts request failing with a server error, in a third run the lessons request failing with a server error, and in a fourth run the lesson not found (R9-S6)
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** while held there is no "Rename" button and the space of its row under the `h1` is kept, so the outline content does not move down when it appears (R9-S3 holds)
- **AND** in the second and third runs there is no "Rename" button while the load error is shown, the space of its row stays kept, so the alert starts where "Loading…" did, and "Rename" fills the kept row once "Try again" has loaded the page, with nothing under the `h1` moving
- **AND** in the fourth run there is no "Rename" button and no kept row

#### Scenario: web-content-structure/R20-S15 "Rename" opens the rename dialog with the current title
- **GIVEN** the lesson "Greetings" loaded
- **WHEN** the teacher presses the head's "Rename"
- **THEN** a dialog titled "Rename lesson" opens with one Title field holding "Greetings", the buttons Cancel and "Rename", and focus on Title (as R6-S10)

#### Scenario: web-content-structure/R20-S16 A renamed lesson changes in the head, the tree and the status
- **GIVEN** the lesson "Greetings" open at 80rem and wider, a part status "Part “Homework” added." shown above the parts, and the backend answering `PATCH /api/teacher/courses/c1/lessons/l1` with 200 and the title "Hello and goodbye"
- **WHEN** the teacher renames the lesson to "Hello and goodbye"
- **THEN** the request body holds only `title` "Hello and goodbye", the dialog closes, the `h1` and the tree's lesson link read "Hello and goodbye", and the address is unchanged
- **AND** the status "Lesson renamed to “Hello and goodbye”." is shown above the parts with `role="status"` in place of the earlier part status
- **AND** focus is on "Rename", now named "Rename: Hello and goodbye"
- **AND** the page replaces its history entry with the same path and search, whose router state `title` is now "Hello and goodbye" (the entry's other state kept, except titles and a part written for another account or with no user id), with no view change and no focus move, so a reload, or Back and then Forward to this entry, with the lessons request held shows "Hello and goodbye" in the `h1`, not "Greetings"
- **AND** at 360 CSS px the title bar's `h1` reads the new title, and with the UI language `ru` and the new title «Привет и пока» the status reads «Урок переименован: «Привет и пока».»

#### Scenario: web-content-structure/R20-S17 Cancel and Escape close the rename dialog without a change
- **GIVEN** the rename dialog opened from the head with the title edited
- **WHEN** the teacher presses Cancel, and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the `h1` and the tree keep the old title, and focus is on "Rename"

#### Scenario: web-content-structure/R20-S18 A rename to the unchanged title is sent as any rename
- **GIVEN** the rename dialog holding "Greetings" unchanged, and the backend answering the `PATCH` with 200 and the title "Greetings"
- **WHEN** the teacher presses "Rename"
- **THEN** the request is sent with `title` "Greetings" (the dialog runs no title rules), the dialog closes, the title stays "Greetings", the status "Lesson renamed to “Greetings”." is shown, and focus is on "Rename"

#### Scenario: web-content-structure/R20-S19 Rename errors stay in the dialog
- **GIVEN** the rename request answered with 400 `VALIDATION_FAILED` and the title codes `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT` one per run, and in another run with status 500
- **WHEN** the teacher presses "Rename" in the dialog
- **THEN** the field-code runs show the translated message under Title with the field marked invalid and focus on it, and the 500 run shows the generic error banner (as R6-S12)
- **AND** in every run the dialog stays open with the entered title, and the `h1` and the tree keep the old title

#### Scenario: web-content-structure/R20-S20 The rename dialog is locked while the request runs
- **GIVEN** the rename request is held
- **WHEN** the teacher presses "Rename" in the dialog, and presses it again
- **THEN** only one request is sent, the submit button is disabled, reads "Renaming…" and has `aria-busy="true"`, and Cancel, the close control and Escape do nothing (as R6-S12)

#### Scenario: web-content-structure/R20-S21 A rename answered 404 shows the lesson not-found state
- **GIVEN** the backend answers the rename request with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Rename" in the dialog
- **THEN** the dialog closes, the page shows the lesson not-found state of R9-S6, there is no "Rename" button and no tree, and focus is on its `h1`

#### Scenario: web-content-structure/R20-S22 The session ends during a create or rename
- **GIVEN** a logged-in teacher on the lesson page
- **WHEN** the create request from the tree, and in a second run the rename request from the head, is answered with 401
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R20-S23 A rename keeps the selected item and the marker
- **GIVEN** the address `?item=d2`, the item `d2` of "Dialogues" selected, the editor pane showing it, and the marker on "Dialogues"
- **WHEN** the teacher renames the lesson successfully
- **THEN** `?item=d2` stays, the editor pane still shows the item, and the marker stays on "Dialogues"

#### Scenario: web-content-structure/R20-S24 Keyboard order with the new buttons
- **GIVEN** the lessons "Greetings" (current, expanded) and "At the market", the parts "Vocabulary" and "Dialogues" of "Greetings", both empty, and no item selected
- **WHEN** the teacher tabs from the top of the page at 80rem and wider, in a second run at 1024 CSS px with the drawer open and in a third run at 360 CSS px
- **THEN** at 80rem and wider the order is the skip link, the rail item, the tree's "Hide", the chevron and the link of "Greetings", the part links "Vocabulary" and "Dialogues", the chevron and the link of "At the market", "Add lesson", then "Rename: Greetings", then "Preview: Greetings", then "Select", then "Import from a file", then "Start live lesson", then "Delete: Vocabulary", "Rename: Vocabulary", "Down: Vocabulary", "Hide from students: Vocabulary", "Add item", "Delete: Dialogues", "Rename: Dialogues", "Up: Dialogues", "Hide from students: Dialogues", "Add item" and "Add part" (a disabled button skipped), as R9-S15 says
- **AND** at 1024 CSS px with the drawer closed the order is the skip link, the rail item, "Show lessons", "Rename: Greetings", "Preview: Greetings", "Select", "Import from a file", "Start live lesson" and then the outline; inside the open drawer it is "Close the lessons", the lessons' chevrons and links and the part links of the expanded lesson, and "Add lesson" as the last stop
- **AND** at 360 CSS px the order is the title bar's back button, "Rename: Greetings", "Preview: Greetings", "Select", "Import from a file", "Start live lesson", the outline's controls and then the tab bar's items, with no "Add lesson"

#### Scenario: web-content-structure/R20-S25 The buttons read in Russian and fit with a long title
- **GIVEN** the UI language `ru`, a lesson with a 200-letter Cyrillic title without spaces, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the lesson page is shown, and the teacher opens the create dialog from the tree (1280 only) and the rename dialog from the head
- **THEN** the tree's button reads «Добавить урок», the head's button reads «Переименовать» with the accessible name «Переименовать: » and the lesson title, and the dialogs read «Новый урок» and «Переименовать урок» with the field «Название» and the buttons «Отмена», «Создать урок» and «Переименовать»
- **AND** in both runs the title wraps and is never truncated, «Переименовать» is on its own row under the title and touches neither the title nor another button, the page has no horizontal scroll, and no text is English

#### Scenario: web-content-structure/R20-S26 Focus goes to the h1 when the width drops below 64rem under the create dialog
- **GIVEN** the lesson "Greetings" with no item selected, and the create dialog opened from the drawer at 1024 CSS px
- **WHEN** the window narrows to 900 CSS px while the dialog is open, so neither the drawer's "Add lesson", nor a tree, nor "Show lessons" is in the page, and the teacher then creates the lesson "Past simple", and in a second run presses Cancel
- **THEN** in both runs the dialog stays open until the create or Cancel, then closes, and focus is on the lesson's `h1` "Greetings", never on `<body>`
- **AND** after the create the page stays on "Greetings", the page's hidden status region (`role="status"`) reads "Lesson “Past simple” added.", and no drawer status region is in the page

#### Scenario: web-content-structure/R20-S27 Focus goes to the h1 when "Rename" leaves the page under its dialog
- **GIVEN** the lesson "Greetings" at 1024 CSS px with `?item=d2` naming an item of "Dialogues", and the rename dialog opened from the head's "Rename"
- **WHEN** the window narrows to 900 CSS px while the dialog is open, so the page shows the phone editor view, which has no "Rename", and the teacher then presses Cancel, and in a second run renames the lesson to "Hello and goodbye"; in a third run "Rename" in the dialog is pressed at 1024 CSS px and the `PATCH` held, the window narrows to 900 CSS px, and the `PATCH` then answers 200
- **THEN** in every run the dialog stays open until Cancel or the save, then closes, and focus is on the lesson's `h1` in the title bar, never on `<body>`
- **AND** after the save the `h1` reads "Hello and goodbye" and `?item=d2` stays
- **AND** in the second and third runs the page's hidden status region (`role="status"`) is in the page and empty while the dialog is open and reads "Lesson renamed to “Hello and goodbye”." after the save (Russian «Урок переименован: «…».»), and the editor view shows no visible status line; the phone back button then shows the outline, which has no visible status line either

#### Scenario: web-content-structure/R20-S28 Focus never falls to the body when the in-place "Add lesson" is gone
- **GIVEN** the lesson "Greetings" with no item selected at 1280 CSS px, and the create dialog opened from the in-place tree's "Add lesson"
- **WHEN** the window narrows to 1024 CSS px while the dialog is open, so the tree becomes a closed drawer, and the teacher then creates the lesson "Past simple", and in a second run presses Cancel; in two further runs the window narrows to 900 CSS px instead
- **THEN** in the two runs at 1024 CSS px focus is on "Show lessons", and in the two runs at 900 CSS px focus is on the lesson's `h1` "Greetings", never on `<body>`
- **AND** in every run the dialog stays open until the create or Cancel, and after a create the page stays on "Greetings", the page's hidden status region (`role="status"`) reads "Lesson “Past simple” added.", and no drawer status region is in the page

#### Scenario: web-content-structure/R20-S29 A lesson created during a held retry stays in the tree
- **GIVEN** the parts request failed and the lessons loaded (R9-S5, first run), the tree listing "Greetings" and "At the market" with "Add lesson", and the teacher has pressed "Try again", whose lessons request is held and will answer "Greetings" and "At the market" only
- **WHEN** the teacher creates the lesson "Past simple" from the tree, answered 201 at position 3, and then the held lessons request answers
- **THEN** after that older answer the tree still lists "Past simple" as the last lesson row, placed by its `position`
- **AND** once the retry has loaded the parts, the outline shows them and "Rename" fills its kept row (R20-S14)

#### Scenario: web-content-structure/R20-S30 A load that finds the lesson gone closes an open lesson dialog
- **GIVEN** the parts request failed and the lessons loaded (R9-S5, first run) at 80rem and wider, "Try again" pressed and its requests held, and the create dialog then opened from the tree's "Add lesson" with a title typed
- **WHEN** the held parts request answers 404 `NOT_FOUND`
- **THEN** the dialog closes, the page shows the not-found state of R9-S6 and focus is on its `h1`, never on `<body>`
- **AND** no create request is sent
- **AND** in a second run the parts request fails with 500 again and the lessons request answers 200 without this lesson: the not-found state shows the same way, the dialog closes and focus is on the `h1`

#### Scenario: web-content-structure/R20-S31 A choice from 64rem keeps the titles of the history entry
- **GIVEN** the lesson page opened by the lesson's title link on the course page at 80rem and wider, and the lesson renamed to "Hello and goodbye" (R20-S16)
- **WHEN** the teacher chooses a row, in a second run creates an item from the picker, and in a third run opens a draft of a type with no starting payload (web-content-items/R15-S1)
- **THEN** in every run the history entry is replaced (the history length does not grow) and its router state still holds the title "Hello and goodbye", the course title and the user id, and no item-entry marker (web-content-items/R1-S36)
- **AND** a reload with the lessons request held shows "Hello and goodbye" in the `h1`
- **AND** in a further run the entry carries the marker (an item tapped at 360 CSS px, the window then widened to 1100): choosing another row removes the marker and keeps the rest of the state

### Requirement: R10 Create a part

"Add part" SHALL open a dialog with one Title field. The dialog SHALL send what was typed to `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts` and show the backend's field codes under Title, a 409 `PART_LIMIT_REACHED` as a banner in the dialog, and any other failure as the generic banner. A created part SHALL appear last, and the dialog SHALL be locked while the request runs.

#### Scenario: web-content-structure/R10-S1 The create dialog starts empty
- **GIVEN** the lesson page with three parts
- **WHEN** the teacher presses "Add part"
- **THEN** a dialog titled "Add a part" opens with the empty field "Title" focused and the buttons "Cancel" (secondary) and "Create part" (primary), and no request is sent

#### Scenario: web-content-structure/R10-S2 A part is created and appears last
- **GIVEN** the create dialog is open and the backend answers the create request with 201 and the part at position 4
- **WHEN** the teacher types "Homework" and presses "Create part"
- **THEN** the request body is `{"title": "Homework"}`, the dialog closes, the part "Homework" is last with the actions "Rename", "Up", "Down", "Delete" and "Hide from students", and the status "Part “Homework” added." is shown above the list with `role="status"`
- **AND** focus is on "Add part"

#### Scenario: web-content-structure/R10-S3 The first part replaces the empty state
- **GIVEN** the lesson has no parts, and the create request is answered with 201
- **WHEN** the teacher creates the part "Vocabulary"
- **THEN** the empty text is gone, the list shows the one part, "Add part" stays after it with focus, and the tree shows the part under the current lesson in place of "No parts yet."

#### Scenario: web-content-structure/R10-S4 Title errors are shown by the backend's codes under Title
- **GIVEN** the backend answers 400 with the field code `REQUIRED` for an empty title, in a second run `TOO_LONG`, in a third run `INVALID_FORMAT`
- **WHEN** the teacher presses "Create part" with an empty title, with a title the backend calls too long and with "!!!"
- **THEN** in every run the dialog stays open, the translated message is shown under Title, Title has `aria-invalid="true"` and `aria-describedby` pointing at the message, and focus is on Title
- **AND** no part is added and no client-side rule rejected the title before the request

#### Scenario: web-content-structure/R10-S5 The part limit is shown as a banner
- **GIVEN** the lesson holds 20 parts and the backend answers the create request with 409 `PART_LIMIT_REACHED` and no field errors
- **WHEN** the teacher presses "Create part" with a valid title
- **THEN** the dialog stays open and shows the danger banner "You have reached the part limit." with `role="alert"`, no message is shown under Title, and the button stays enabled

#### Scenario: web-content-structure/R10-S6 Another failure shows the generic banner
- **GIVEN** the backend answers the create request with status 500
- **WHEN** the teacher presses "Create part"
- **THEN** the dialog stays open with the translated generic error banner, the typed title is kept and the list is unchanged

#### Scenario: web-content-structure/R10-S7 The dialog is locked while the request runs
- **GIVEN** the create request is held
- **WHEN** the teacher presses "Create part"
- **THEN** the button is disabled, reads "Creating…", has `aria-busy="true"` and keeps its width, "Cancel" and the close control are disabled, Title is read-only and Escape does nothing

#### Scenario: web-content-structure/R10-S8 Cancel and Escape close the dialog without a request
- **GIVEN** the create dialog is open with a typed title
- **WHEN** the teacher presses "Cancel", and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the list is unchanged, and focus is on "Add part"

#### Scenario: web-content-structure/R10-S9 A lesson that is gone when a part is created
- **GIVEN** the backend answers the create request with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Create part"
- **THEN** the dialog closes, the page shows the lesson not-found state of R9-S6, and focus is on its `h1`

#### Scenario: web-content-structure/R10-S10 "Add part" is offered only once the parts have loaded
- **GIVEN** the parts request is held, in a second run it fails
- **WHEN** the teacher opens the lesson page
- **THEN** in both runs there is no "Add part" button, and after a successful retry it appears

#### Scenario: web-content-structure/R10-S11 The create dialog in Russian and on a phone
- **GIVEN** the UI language is `ru` in one run and `en` in another, at 360 CSS px, with a field error and a limit banner shown
- **WHEN** the teacher opens the create dialog
- **THEN** in Russian it reads «Новая часть», «Название», «Отмена», «Создать часть», «Создание…», the status «Часть «…» добавлена.» and the limit banner «Достигнут предел числа частей.»
- **AND** in both languages the dialog fits the screen and scrolls inside itself when taller than the viewport, the buttons are stacked with "Cancel" above the primary, and no text is truncated
- **AND** Tab does not leave the open dialog, the order is Title, "Cancel", "Create part", and the close control is not the first focus
