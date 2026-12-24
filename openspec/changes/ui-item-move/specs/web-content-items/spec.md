# Spec Delta

## MODIFIED Requirements

### Requirement: R3 Move and delete an item from the editor head

The editor head SHALL hold the word buttons "Up", "Down", "Delete" and "Move". "Up" and "Down" move the selected item by one position and are disabled at the ends; "Delete" opens a confirmation dialog with the safe choice first and the affected-student line of web-content-structure R13-R15, and removes the item once confirmed; "Move" opens the move dialog of web-content-structure R17 and is never disabled. Each placement of the head and the focus after each action is a scenario.

#### Scenario: web-content-items/R3-S1 The actions sit at the right of the title when they fit
- **GIVEN** the editor column (the pane's inner width up to `--reading-width`) at 80rem and wider with enough width for the title block's minimum plus the buttons, an item "Theory" selected, UI language `en`
- **WHEN** the editor head is shown
- **THEN** the buttons "Up", "Down", "Delete" and "Move" sit in one group at the right on the baseline of the title's first line, `--space-adjacent` apart, and the identity block (icon, title, position line) fills the rest of the line to their left
- **AND** the tab order is "Up", "Down", "Delete", "Move" and their accessible names are "Up: ", "Down: ", "Delete: " and "Move: " followed by the item's title (or type name)

#### Scenario: web-content-items/R3-S2 The actions drop under the title when the head is too narrow
- **GIVEN** the editor column whose inner width is less than the title block's minimum width (20rem, `calc(var(--reading-width) / 2)`, no token) plus the group of the four buttons plus the gap between them: the UI language `ru`, where «Вверх», «Вниз», «Удалить» and «Переместить» are wide, at 1024 CSS px, at 1280 with the tree and at 1280 with the tree hidden, and the UI language `en` at 1280 with the tree
- **WHEN** the editor head is shown
- **THEN** the group of buttons wraps below the identity block, start-aligned with the icon, with the same gaps, and the identity block keeps at least the minimum width
- **AND** the tab order and the accessible names are those of R3-S1, and the same item in `en` at 1280 CSS px with the tree hidden shows R3-S1

#### Scenario: web-content-items/R3-S3 On phones "Delete" is on the title line and "Up" and "Down" below
- **GIVEN** the editor view at 360 CSS px with an item "Theory" selected in a part with a short name
- **WHEN** the head is shown
- **THEN** the first line holds the muted type icon and the heading "Theory" with "Delete" at the right of that line, the position line "Item 2 of 3 in “Vocabulary”" follows under the title, and "Up", "Down" and "Move" are on the line below, `--space-adjacent` apart and `--space-adjacent` below the line above
- **AND** the tab order is "Delete", "Up", "Down", "Move", the visual order

#### Scenario: web-content-items/R3-S4 A long part name or Russian wraps on phones
- **GIVEN** the editor view at 360 CSS px with a part named with 60 letters and a 200-letter item title, and in a second run the UI language `ru`
- **WHEN** the head is shown
- **THEN** the title and the position line wrap and are never truncated, "Delete" («Удалить») stays at the right of the title's first line, and "Up", "Down" and "Move" («Вверх», «Вниз», «Переместить») share the line below or wrap to a second line, never overlapping or touching "Delete"
- **AND** the page has no horizontal scroll, and no minimum title width applies on phones (it would overflow the 312 CSS px of inner width at 360)

#### Scenario: web-content-items/R3-S5 "Up" is disabled on the first item and "Down" on the last
- **GIVEN** a part with three items, and a part with one item
- **WHEN** the first item, the last item and the only item are selected in turn
- **THEN** for the first item "Up" is natively disabled with the muted disabled opacity and "Down" is enabled; for the last item "Down" is disabled and "Up" enabled; for the only item both are disabled, and a disabled button is skipped by Tab

#### Scenario: web-content-items/R3-S6 "Down" moves an item by one position
- **GIVEN** the part "Vocabulary" with the items A, B, C and B selected at 80rem and wider
- **WHEN** the teacher presses "Down"
- **THEN** one `PATCH .../items/{id}/position` with `{"position": 3}` is sent, the position taken from B's index in the shown list plus one, and the list is requested again
- **AND** the rows read A, C, B, B is still selected, the head reads "Item 3 of 3 in “Vocabulary”", the hidden status "Item moved to position 3 of 3." is announced, and the part is the part of the last action
- **AND** focus stays on "Down" until it becomes disabled (R3-S8)

#### Scenario: web-content-items/R3-S7 "Up" moves an item by one position
- **GIVEN** the items A, B, C with B selected
- **WHEN** the teacher presses "Up"
- **THEN** one request with `{"position": 1}` is sent, the rows read B, A, C, the head reads "Item 1 of 3 in “Vocabulary”", and "Up" has become disabled, so focus moves to "Down" (R3-S8)

#### Scenario: web-content-items/R3-S8 After a move to the first position focus goes to "Down"
- **GIVEN** the items A, B, C with B selected and focus on "Up"
- **WHEN** the teacher presses "Up" and the list answers
- **THEN** focus is on "Down", not on `<body>` and not on the disabled "Up"

#### Scenario: web-content-items/R3-S9 After a move to the last position focus goes to "Up"
- **GIVEN** the items A, B, C with B selected and focus on "Down"
- **WHEN** the teacher presses "Down" and the list answers
- **THEN** focus is on "Up", not on `<body>` and not on the disabled "Down"

#### Scenario: web-content-items/R3-S10 Repeated presses while a move runs are ignored
- **GIVEN** the move request held
- **WHEN** the teacher presses "Down" twice and then "Delete", "Move" and the "Add item" of any part while the request is held
- **THEN** exactly one request is sent, the buttons are not disabled (focus is not lost), "Delete" and "Move" open no dialog and "Add item" opens no picker until the list answers

#### Scenario: web-content-items/R3-S11 A failed move shows an alert under the head and reloads the list
- **GIVEN** the move request answered with 500
- **WHEN** the teacher presses "Down"
- **THEN** a danger alert "Something went wrong. Please try again." is shown directly under the editor head, one `--space-inline` below it, the list is requested again, and the rows keep their order of the answer
- **AND** focus stays on "Down"

#### Scenario: web-content-items/R3-S12 A failed reload after a move keeps the rows and offers "Try again"
- **GIVEN** the move answered 200 and the list request after it fails
- **WHEN** the teacher presses "Down"
- **THEN** the old rows stay in their order, and an alert "The items could not be loaded." with a secondary "Try again" button is shown above the rows of that part, and focus stays on the pressed button; the alert is one `--space-inline` above the first row
- **AND** pressing "Try again" requests the list again and, once it answers, removes the alert, and focus, when it was on "Try again" and was not moved to another control while the request ran, moves to that part's "Add item"

#### Scenario: web-content-items/R3-S13 An item that no longer exists when it is moved
- **GIVEN** the move answered 404 `NOT_FOUND` and the list after it no longer holds the item
- **WHEN** the teacher presses "Down"
- **THEN** an alert "This item no longer exists. The list has been updated." is shown above the rows of that part, one `--space-inline` above the first row, the row is removed, the selection and `?item` are cleared, and the editor pane shows the prompt of web-content-items/R1-S18
- **AND** focus goes to the next row in that part, else the previous row, else that part's "Add item"
- **AND** when the item has unsaved changes (web-content-items/R8), the alert is shown and the row removed as above, but the editor pane shows the state of web-content-items/R8-S19 in place of the prompt, with the typed title and text kept, `?item` still naming the item and focus on "Close item"; "Close item" then clears the selection and `?item` and moves focus by the rule above

#### Scenario: web-content-items/R3-S14 "Delete" opens a plain confirmation dialog with the safe choice first
- **GIVEN** the item "Theory" selected, in a second run the UI language `ru` and in a third run 360 CSS px
- **WHEN** the teacher presses "Delete"
- **THEN** a modal dialog "Delete “Theory”?" (Russian «Удалить «Теория»?») opens with the position line first, as its own paragraph ("Item 1 of 2 in “Greetings”", Russian «Элемент 1 из 2 в части «Greetings»»), then the text "The item is deleted. This cannot be undone.", and the buttons "Keep item" first and the danger "Delete item" second, as in the lesson and part delete dialogs (Russian «Оставить элемент» and «Удалить элемент»), stacked on phones
- **AND** focus is on "Keep item", and no `DELETE` is sent

#### Scenario: web-content-items/R3-S15 "Keep item" closes the dialog without a request
- **GIVEN** the delete dialog open
- **WHEN** the teacher activates "Keep item"
- **THEN** the dialog closes, no `DELETE` is sent, and focus is on the head's "Delete" (on phones too)

#### Scenario: web-content-items/R3-S16 Escape closes the dialog without a request
- **GIVEN** the delete dialog open and idle
- **WHEN** the teacher presses Escape
- **THEN** the dialog closes, no `DELETE` is sent, and focus is on the head's "Delete"

#### Scenario: web-content-items/R3-S17 A deleted item is removed and focus goes to the next row
- **GIVEN** the part "Vocabulary" with the items A, B, C, B selected, and the delete answering 204, at 80rem and wider
- **WHEN** the teacher confirms "Delete item"
- **THEN** one `DELETE` is sent, the dialog closes, the row of B is removed at once, the rows read A, C with "Item 2 of 2" for C, the count reads "2 items", the selection and `?item` are cleared, and the editor pane shows its prompt
- **AND** the hidden status "Item deleted." (Russian «Элемент удалён.») is announced and the list is requested again
- **AND** focus is on the row of C, the next row in the part

#### Scenario: web-content-items/R3-S18 Deleting the last item moves focus to the previous row
- **GIVEN** the items A, B, C with C selected
- **WHEN** the teacher confirms the delete
- **THEN** focus is on the row of B

#### Scenario: web-content-items/R3-S19 Deleting the only item moves focus to "Add item"
- **GIVEN** a part with one item selected
- **WHEN** the teacher confirms the delete
- **THEN** the part shows the empty text of web-content-items/R1-S7 and its count reads "0 items", and focus is on that part's "Add item"

#### Scenario: web-content-items/R3-S20 The delete dialog is locked while the request runs and failures stay in it
- **GIVEN** the delete request held, in a second run answered with 500
- **WHEN** the teacher confirms "Delete item"
- **THEN** while held the confirm button reads "Deleting…" (Russian «Удаление…») with its width kept and `aria-busy="true"`, "Keep item" and the close button are disabled and Escape does not close the dialog
- **AND** on the 500 the dialog stays open with a danger banner holding the translated text of the answer's code, as the lesson and part delete dialogs do (for `INTERNAL_ERROR` "Something went wrong on our side. Please try again later.", Russian «Что-то пошло не так на нашей стороне. Попробуйте позже.»), the buttons are enabled again, focus is on the confirm button "Delete item" (it was disabled and busy, so the page sets the focus), nothing is removed, and "Keep item" and Escape close it as in R3-S15 and R3-S16

#### Scenario: web-content-items/R3-S21 An item that is already gone when it is deleted
- **GIVEN** the delete answered 404 `NOT_FOUND`
- **WHEN** the teacher confirms "Delete item"
- **THEN** the dialog closes, the alert of web-content-items/R3-S13 is shown, the row is removed, the selection is cleared, and focus follows the rule of R3-S17 to R3-S19

#### Scenario: web-content-items/R3-S22 A failed reload after a delete keeps the remaining rows
- **GIVEN** the delete answered 204 and the list request after it fails
- **WHEN** the teacher confirms "Delete item"
- **THEN** the rows without the deleted item stay, an alert "The items could not be loaded." with "Try again" is shown above them, and focus is on the row that the rule of R3-S17 to R3-S19 names; pressing "Try again" moves focus to that part's "Add item" once the alert is gone, unless the teacher moved focus to another control while the request ran

#### Scenario: web-content-items/R3-S23 On phones a delete returns to the outline
- **GIVEN** the editor view at 360 CSS px of the second of three items, the delete answering 204, and in a second run the item gone (404) when it is moved
- **WHEN** the teacher confirms the delete, and in the second run presses "Down"
- **THEN** in both runs the outline is shown with `?item` removed, the row is removed, and focus is on the next row, else the previous row, else that part's "Add item"
- **AND** the editor's history entry is replaced by the outline address (the history length does not grow), so the browser's Back never reopens the deleted item
- **AND** the title bar shows the course parent line again and its back button leads to the course (web-content-structure/R9-S13)
- **AND** when in the second run the item has unsaved changes (web-content-items/R8), the row is removed as above, but the editor view stays open in the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still naming the item and focus on "Close item"; "Close item" then returns to the outline exactly as the second run says above

#### Scenario: web-content-items/R3-S24 Move and delete in Russian
- **GIVEN** the UI language `ru`
- **WHEN** the teacher opens an item and its delete dialog
- **THEN** the head reads «Вверх», «Вниз», «Удалить» and «Переместить», the names «Вверх: », «Вниз: », «Удалить: » and «Переместить: » and the item's title, the position line «Элемент 2 из 3 в части «Лексика»» and the statuses «Элемент перемещён на позицию 3 из 3.» and «Элемент удалён.»
- **AND** no text in the head, the dialog or the alerts is English

#### Scenario: web-content-items/R3-S25 The session ends during a move or a delete
- **GIVEN** a logged-in teacher
- **WHEN** a move, a delete or the list request after one is answered with 401, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R3-S26 Item requests and part requests exclude each other
- **GIVEN** at 80rem and wider an item selected, and in one run a part move held (or the list request after it), in a second run an item move held (or the list request after a move or a delete)
- **WHEN** in the first run the teacher presses "Up", "Down", "Delete" and "Move" in the editor head and "Add item" of any part, and in the second run presses "Rename", "Up", "Down" and "Delete" of a part head and "Add part"
- **THEN** in both runs only the held request is sent, no dialog or picker opens, and the buttons are not disabled
- **AND** once the answer and the list request after it have returned, the presses act again
- **AND** the same holds while a delete of an item or a create runs, and a press on a row still selects (R2-S26)

#### Scenario: web-content-items/R3-S27 At wide panes the head and the text share one column
- **GIVEN** an item of a registered type selected at 1440 CSS px with the tree (the editor's inner width about 711 CSS px, below 50rem), and in a second run at 1280 CSS px with the tree, UI language `en`
- **WHEN** the editor pane is shown
- **THEN** the head, the Title field, the editor, the footer and the "How students see it" section sit in that order in one column at most `--reading-width` (40rem) wide, start-aligned in the pane
- **AND** the surface to the right of the column is empty at 1440, and EH1 or EH2 is decided by the column's width, not the pane's
- **AND** at 1440 the actions are on the title line (R3-S1) and the right edge of the "Move" button is level with the right edge of the column
- **AND** at 1280 with the tree the column fills the pane and the actions are under the identity block (R3-S2)

#### Scenario: web-content-items/R3-S28 A part that is gone when its item is moved or deleted leaves the outline
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider with an item of "Words" selected, and "Words" deleted in another tab, so the move answers 404 `NOT_FOUND` and the items request of "Words" after it answers 404 too; in a second run the same with the delete answering 404; in a third run the whole lesson deleted in another tab, so the parts request answers 404 as well
- **WHEN** the teacher presses "Up", and in the second run confirms "Delete item"
- **THEN** the row is removed and the items of "Words" are requested again (R3-S13, R3-S21); on their 404 the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its rows and alerts, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and focus is on the head of "Dialogues", the next part (else the previous part's head, else "Add part"), as in web-content-structure/R11-S11
- **AND** no alert "The items could not be loaded." with a "Try again" that can never succeed is left
- **AND** in the third run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`
- **AND** when the item has unsaved changes (web-content-items/R8), in the first run "Words" leaves the outline and the message is shown as above, but the editor pane shows the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still naming the item and focus on "Close item", and "Close item" then clears the selection and `?item` and moves focus to the head of "Dialogues" by the rule above; in the third run the not-found state replaces the page and the typed text with it

#### Scenario: web-content-items/R3-S29 A move answered 404 after another item was selected keeps that selection
- **GIVEN** the part "Vocabulary" with the items A and B at 80rem and wider, A selected and already deleted in another tab, and the move request held
- **WHEN** the teacher presses "Down", then clicks the row of B (a row press still selects, R3-S26), and then the move answers 404 `NOT_FOUND`
- **THEN** the row of A is removed, the alert "This item no longer exists. The list has been updated." of R3-S13 is shown above the rows of "Vocabulary" and the list is requested again as in R3-S13, but B stays selected with `?item` naming B, the editor pane shows B, and focus stays on the row of B
- **AND** the selection is cleared and focus moves to the neighbour of the gone row (R3-S13) only when the gone item is still the selected one when the answer arrives

#### Scenario: web-content-items/R3-S30 On phones a move answered 404 after going back to the outline focuses the neighbour row
- **GIVEN** the editor view at 360 CSS px of B, the second of the items A, B, C of "Vocabulary", opened by a tap from the outline (R1-S24), B deleted in another tab, and the move request held
- **WHEN** the teacher presses "Up", then the browser's Back, and in a second run the title bar's back button, so the outline is shown with focus on the row of B (R1-S25), and then the move answers 404 `NOT_FOUND`
- **THEN** in both runs the row of B is removed, the alert of R3-S13 is shown above the rows of "Vocabulary", and focus is on the row of C, the next row (else the previous row, else that part's "Add item", the rule of R3-S23), never on `<body>`

#### Scenario: web-content-items/R3-S31 From an editor width of 50rem the form and the preview sit side by side
- **GIVEN** an item of a registered type with a text taller than the pane, selected at 1920 CSS px with the tree hidden (the editor's inner width 50rem or more), and in a second run an item of a type with no registry entry
- **WHEN** the editor pane is shown and the teacher scrolls the pane to the end of the text
- **THEN** the head spans the editor's inner width, and below it the form column (the Title field, the editor and the footer) sits on the left and the "How students see it" section on the right, each at least `--editor-column-min` wide with `--space-section` between them, with no `--reading-width` cap on the two columns
- **AND** the section stays in view at the top of the pane while the pane scrolls, and the footer stays within the form column and never covers the section
- **AND** EH1 or EH2 is decided by the head's width, and in the second run the pane shows the head alone (R1-S4)

#### Scenario: web-content-items/R3-S32 "Move" is on every saved item's head and on no draft
- **GIVEN** a part with three items, a part with one item, an item of a type with no registry entry and an open draft (R15-S1), and an item whose list is still loading
- **WHEN** the first item, the last item, the only item, the "Other" item, the draft and the loading item are selected in turn
- **THEN** every saved item's head, the "Other" one included, shows an enabled "Move"
- **AND** the draft's head shows no "Move", as it shows no "Up", "Down" or "Delete", and while the pane shows "Loading…" it has no head and no "Move"

#### Scenario: web-content-items/R3-S33 "Move" is ignored while another request of the page runs
- **GIVEN** an item selected, and, one per run, a held Save of it, a held create of an item, a held delete and a held part move
- **WHEN** the teacher presses "Move"
- **THEN** no dialog opens, no "Discard changes?" is asked and no course, lesson or part list is requested for the dialog, the button is not disabled and keeps focus
- **AND** once the request and the list request after it have answered, "Move" acts again

#### Scenario: web-content-items/R3-S34 "Move" on an item that is gone
- **GIVEN** an item with unsaved changes in the state of R8-S19: in a first run entered by one of the page's own gone paths, which has already removed its row (R3-S13), and in a second run entered by a Save answered 404, so its row is still listed
- **WHEN** the teacher presses "Move"
- **THEN** in the first run nothing happens, as for "Up", "Down" and "Delete": no dialog, no question and no request, and the typed title and text stay
- **AND** in the second run "Discard changes?" is asked first (web-content-structure R17-S14), "Keep editing" keeps the typed text, and after "Discard changes" the move request or the count request answers 404 and the dialog shows the gone state of web-content-structure R17-S17
