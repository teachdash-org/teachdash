# Spec Delta

## MODIFIED Requirements

### Requirement: R9 The lesson page and the lesson tree

The lesson page SHALL list parts by position under the `h1`. A missing lesson or 404 SHALL give not-found. It SHALL show loading, empty and load-failed states, and "Add part" once loaded. The tree SHALL be in place from 80rem, a drawer from 64rem, absent below (back button). Part heads SHALL show counts, and actions by the reveal rule, hidden ones keeping their space. Link state titles and parts SHALL count only for their writer. Select mode (web-homework R1) hides "Add part" and part actions.

#### Scenario: web-content-structure/R9-S1 A lesson title opens the lesson page
- **GIVEN** a logged-in teacher on `/teacher/courses/c1` with the lesson "Greetings" (id `l1`), at 64rem and wider
- **WHEN** the teacher activates the title link "Greetings"
- **THEN** the address is `/teacher/courses/c1/lessons/l1`, the one `h1` reads "Greetings" and has focus
- **AND** the rail item "Courses" has `aria-current="page"` and there is no back button

#### Scenario: web-content-structure/R9-S2 Each part is shown in order with its actions
- **GIVEN** the backend returns, by position, the parts "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3) for the lesson "Greetings", and the items request of each part answers an empty list
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** a list named "Parts" shows the parts in the order returned, each as a heading of level 2 with the part title and the word button "Delete" at the right on the first line, and the word buttons "Rename", "Up" and "Down" on a second line
- **AND** the accessible names of the buttons are "Rename: ", "Up: ", "Down: " and "Delete: " followed by the part title, and every part shows all four buttons at once because every part is empty (R9-S18)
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
- **THEN** the page has no horizontal scroll, the long title wraps and is never truncated, "Delete" stays at the right of the first line, and "Rename", "Up" and "Down" are on the next line, wrapping to a second line when they do not fit
- **AND** "Add part" fills the row height under the last part and the last element is not hidden by the fixed tab bar

#### Scenario: web-content-structure/R9-S15 The page reads in Russian and works by keyboard
- **GIVEN** the UI language is `ru`, the course "Английский B1" with the lessons "Приветствия" and "На рынке" and the parts "Лексика" and "Диалоги"
- **WHEN** the teacher opens the lesson page at 80rem and wider, and tabs from the top of the page
- **THEN** the list is named «Части», the buttons read «Добавить часть», «Переименовать», «Вверх», «Вниз» and «Удалить» with the accessible names «Переименовать: », «Вверх: », «Вниз: » and «Удалить: » and the part title, the empty text reads «Частей пока нет. Добавьте первую часть кнопкой ниже.», each part reads «0 элементов», «Элементов пока нет. Добавьте первый элемент кнопкой ниже.» and «Добавить элемент», the load error reads «Не удалось загрузить части.» and the not-found text reads «Урок не найден. Вернитесь к курсу и выберите другой урок.» with the link «К курсу»
- **AND** the tree reads «Курс», «Скрыть», «Показать уроки», «Закрыть список уроков», «Загрузка…» and «Частей пока нет.», each chevron is named «Показать части: » and the lesson title, the drawer is named «Уроки», and no text is English
- **AND** the tab order is the skip link, the rail item, the tree (its "Hide" button, then each lesson's chevron and link and the part links of an expanded lesson, then "Add lesson" (R20)), then the outline head's "Rename" (R20), then its "Preview" (web-content-items/R21), then its "Select" (web-homework R1), then the outline, where each part's buttons come in the visual order "Delete", "Rename", "Up", "Down" (the name heading is not a tab stop), then that part's "Add item" and then the next part, and after the last part "Add part", with a disabled button skipped
- **AND** at 200% browser zoom the page has no horizontal scroll and no control or text is clipped

#### Scenario: web-content-structure/R9-S16 A revealed part head shows both action lines
- **GIVEN** the lesson "Greetings" with the parts "Vocabulary" (three items, the second selected) and "Dialogues" (two items, none selected), at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** the head of "Vocabulary" has a name line with the `h2` "Vocabulary", the muted count "3 items" beside it and the word button "Delete" at the right on that line's baseline, `--space-inline` apart, and a second line with "Rename", "Up" and "Down", `--space-adjacent` apart and `--space-adjacent` below the name line
- **AND** the tab order inside the head is "Delete", "Rename", "Up", "Down" and their names are "Delete: ", "Rename: ", "Up: " and "Down: " followed by the part title

#### Scenario: web-content-structure/R9-S17 A part head that is not revealed shows only its name and count
- **GIVEN** the same lesson, and the head of "Dialogues" with items, no selected item in it, no keyboard focus in it and not the part of the last action
- **WHEN** the lesson page is shown at 80rem and wider
- **THEN** the head of "Dialogues" shows the name line with the `h2` and the count "2 items"; "Delete" and the second line are not visible, and each keeps its space
- **AND** the four buttons are not visible, not in the accessibility tree, not in the tab order and cannot be pressed: a press where one of them would be opens nothing and sends no request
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
- **THEN** every head shows the name line with "Delete" at the right of the first line and the second line with "Rename", "Up" and "Down", wrapping to a second line when they do not fit, and the count beside the name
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
- **THEN** when focus enters the row by keyboard the head of the second part shows both lines, and Shift+Tab reaches its "Down", then "Up", "Rename" and "Delete" in turn; the heading is not a tab stop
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
- **THEN** focus goes from the first part's "Add item" to the second part's "Delete", "Rename", "Up", "Down", its rows (the second skip link "Go to the item editor" right after the selected row of the second part, web-content-items/R14), its "Add item", then the third part's first row (its head is hidden until focus enters it, R9-S23), its remaining rows, its "Add item", "Add part" and then the editor pane's controls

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
- **AND** by keyboard Shift+Tab reaches "Down" unless disabled, "Up" and "Rename" in turn, Enter opens the rename dialog, and focus returns to "Rename" when it closes

## ADDED Requirements

### Requirement: R27 The lesson tree's spacing and rows

In the lesson tree, in place and in the drawer, lesson rows SHALL be evenly spaced: one name-to-count distance, the chevron centred on the name's first line, space around a wrapped name and inside the current lesson's block, and a guide line ending at the last part. A lesson's name and count line SHALL be one row for hover, focus and press, which opens the lesson; the link's accessible name and the plain count text SHALL stay as they are.

#### Scenario: web-content-structure/R27-S1 The count stands equally far from one-line and wrapped names
- **GIVEN** a lesson whose name takes one line in the tree and a lesson whose name takes two or more, both with counts, a fine pointer, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the distance from the last line of the name to the first line of the count is the same for both rows (within 1 CSS px)
- **AND** the count starts where the name starts, and nothing overlaps or is cut

#### Scenario: web-content-structure/R27-S2 A wrapped lesson name has space above and below
- **GIVEN** a lesson whose name takes two or more lines, with counts, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the name's first line is at least `--space-adjacent` below the top edge of its row, and its last line at least `--space-adjacent` above the count line (within 1 CSS px)

#### Scenario: web-content-structure/R27-S3 The chevron is centred on the first line of the name
- **GIVEN** a lesson whose name takes one line and a lesson whose name takes two or more, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer), once with a fine pointer and once with a coarse pointer
- **WHEN** the tree is shown, collapsed and expanded
- **THEN** in every row the vertical centre of the chevron is at the vertical centre of the first line of the name (within 1 CSS px)

#### Scenario: web-content-structure/R27-S4 The current lesson's block has space above the name and below the last part
- **GIVEN** the current lesson with three parts, expanded, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the white block has at least `--space-adjacent` between its top edge and the lesson's row, and between the last part row and its bottom edge
- **AND** the guide line ends at the bottom of the last part row, not at the block's edge
- **AND** while the parts are loading, have failed or are none, the row shown in their place has the same space below it

#### Scenario: web-content-structure/R27-S5 A collapsed current lesson keeps the space
- **GIVEN** the current lesson collapsed with its chevron, with a one-line name and in a second case a wrapped one, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the white block has at least `--space-adjacent` above the lesson's row and below it

#### Scenario: web-content-structure/R27-S6 A row without a count line is the name alone
- **GIVEN** a lesson whose listed counts are invalid (R21-S9), one of them with a wrapped name, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown and the row is pointed at and focused by keyboard
- **THEN** the row has no count line and no empty space for one, the chevron is centred on the name's first line and a wrapped name has space above and below
- **AND** the hover fill and the focus ring cover the name's row

#### Scenario: web-content-structure/R27-S7 Hover covers the name and the count as one row
- **GIVEN** a lesson row with a count line, a pointer that can hover, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the pointer is over the name, and in a second run over the count
- **THEN** in both runs one hover fill covers the name and the count line, and not the chevron
- **AND** pointing at the chevron fills the chevron alone, as before

#### Scenario: web-content-structure/R27-S8 The focus ring surrounds the name and the count
- **GIVEN** a lesson row with a count line, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer), and in a further run forced colours
- **WHEN** the lesson link is focused by keyboard
- **THEN** the focus ring runs inside the edges of the same box as the hover fill, around name and count, and is not clipped
- **AND** in forced colours a focus ring is still visible on the row

#### Scenario: web-content-structure/R27-S9 A press on the count opens the lesson
- **GIVEN** a lesson other than the current one with a count line, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the teacher clicks its count line
- **THEN** that lesson's page opens as from its name, in the drawer closing it
- **AND** with unsaved changes the click asks "Discard changes?" first, as on the name (web-content-items R8-S24)
- **AND** a Cmd-click or Ctrl-click on the count opens the lesson in a new tab and leaves the page as it is

#### Scenario: web-content-structure/R27-S10 The row is still one link with the same name
- **GIVEN** the row "Greetings" with "3 parts, 12 items", the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is read by assistive technology and walked with Tab
- **THEN** the row holds one link named by the lesson title, with no description from the count, and one tab stop for it after the chevron
- **AND** the count is plain text after the link, not part of it (R21-S10)

#### Scenario: web-content-structure/R27-S11 A touch screen keeps the geometry
- **GIVEN** a coarse pointer, a lesson with a one-line name and one with a wrapped name, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown and the teacher taps the count line of another lesson
- **THEN** the name-to-count distance is equal for both rows, the chevron is centred on the first line and a wrapped name has space above and below
- **AND** the tap opens that lesson
