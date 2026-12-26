# Spec Delta

## MODIFIED Requirements

### Requirement: R1 The teacher selects items of a lesson
The loaded lesson page SHALL offer a quiet "Select", without an icon, after "Preview" in the outline head. It SHALL start select mode, after "Discard changes?" when work is unsaved: the editor closes and the head, part and add actions are not shown. Item rows SHALL get checkboxes, disabled with a reason for display-only types and hidden items (web-content-items R23). A bar SHALL show the ticked count, "Add to homework" and "Cancel selection". Back or Forward to `?item` SHALL end the mode.

#### Scenario: web-homework/R1-S1 "Select" follows "Preview" once the page has loaded
- **GIVEN** the lesson "Greetings" of the course "English B1", in one run with two parts, in a second with no parts, in a third with the parts request held and in a fourth with it failed
- **WHEN** the teacher opens the lesson page
- **THEN** in the first two runs a quiet button "Select", a word with no icon, stands after "Preview" in the outline head and is the next tab stop after it, whether or not any item can be selected
- **AND** in the third and fourth runs there is no "Select"
- **AND** at 360 CSS px "Select" is in the head row of the outline view, and the editor view has none

#### Scenario: web-homework/R1-S2 Entering select mode turns the rows into checkbox rows
- **GIVEN** the lesson page at 80rem with the gap-fill item "Fill the gaps" open with no unsaved changes, so the address has `?item`
- **WHEN** the teacher presses "Select"
- **THEN** every item row is a label holding a native checkbox, the type and the text, with the accessible name "{type}, {text}", and no row is a button
- **AND** every part's "Delete", "Rename", "Up" and "Down", every "Add item" and "Add part" are not rendered, and the head's "Rename", "Preview", "Select", "Import from a file" (web-import R1) and "Start live lesson" (web-live-lesson R1) are not shown: not visible, not focusable and not in the accessibility tree, while the part names, their item counts and the lesson tree stay
- **AND** `?item` is gone from the address, the editor pane shows its empty text, the bar shows "Selected: 0", "Add to homework" and "Cancel selection", a live region says "Selected: 0", and focus is on the first enabled checkbox, or on "Cancel selection" when there is none
- **AND** a status message the page showed before, such as "Part added: Words.", is gone

#### Scenario: web-homework/R1-S3 Unsaved work asks "Discard changes?" first
- **GIVEN** an item with unsaved changes open, in a second run an open draft that is not saved, and in a third run an item whose Save is held
- **WHEN** the teacher presses "Select", presses "Keep editing", presses "Select" again and then "Discard changes"
- **THEN** after "Keep editing" the mode is not entered, the typed text is kept and focus is on "Select"
- **AND** after "Discard changes" the mode is entered and the editor is closed, and in the first two runs no request has saved the changes or created the draft
- **AND** in the third run the question is asked as for a row press, and the Save's answer then changes neither the mode nor the address

#### Scenario: web-homework/R1-S4 Ticking a row counts it and fills it
- **GIVEN** select mode on a lesson with the items "Fill the gaps" and "Скажи привет" in two parts
- **WHEN** the teacher presses the text of the first row, then presses Space on the second row's checkbox, then unticks the first
- **THEN** the count reads "Selected: 1", "Selected: 2" and "Selected: 1", a live region says each, and no editor opens
- **AND** a ticked row has the `--color-accent-subtle` fill and no 3px bar, and an unticked one does not

#### Scenario: web-homework/R1-S5 Only items of the display-only types are disabled
- **GIVEN** a lesson holding items of the types theory, image, audio, video, link, embed and wordlist, and a voice-recording item, a photo-answer item, a gap-fill item and an item of a type the client does not know
- **WHEN** the teacher enters select mode
- **THEN** the checkboxes of the first seven are natively disabled and not tab stops, each row shows "Cannot be added: there is nothing to answer." linked to its checkbox by `aria-describedby`, only the box is dimmed, and pressing the row ticks nothing
- **AND** the checkboxes of the other four are enabled and show no reason

#### Scenario: web-homework/R1-S6 A lesson with nothing to select, empty, or not loaded
- **GIVEN** a lesson whose items are all of display-only types; in a second run one part's items request held; in a third run one part's items request failed; in a fourth run a lesson with one part that has no items; and in a fifth run a lesson with no parts
- **WHEN** the teacher enters select mode, and in the third run presses that part's "Try again" after the backend recovers
- **THEN** in the first, fourth and fifth runs the bar says "Nothing here can be added to homework."
- **AND** in the second and third runs that part shows its "Loading…" or its error with "Try again" as outside the mode, the bar does not say "Nothing here can be added to homework.", and once its items have loaded their rows come as checkbox rows
- **AND** in the third run focus, if still on "Try again", goes to that part's first enabled checkbox, else to the part's head, else to the next part's head, else to "Cancel selection", never to `<body>`
- **AND** the empty part reads "No items yet." and the lesson with no parts "No parts yet." (Russian «Элементов пока нет.» and «Частей пока нет.»), with no words about a button

#### Scenario: web-homework/R1-S7 "Add to homework" with none or more than 50 ticked
- **GIVEN** select mode on a lesson with 51 items that can be selected
- **WHEN** the teacher presses "Add to homework" with none ticked, then with all 51 ticked, then with 50 ticked
- **THEN** the button is enabled each time, the first two presses show "Choose at least one item." and "Choose no more than 50 items." as an alert in the bar above its buttons, with no dialog and no request, and the message goes when the number ticked changes
- **AND** with 50 ticked the dialog of R2 opens

#### Scenario: web-homework/R1-S8 "Cancel selection" ends the mode
- **GIVEN** select mode with two items ticked
- **WHEN** the teacher presses "Cancel selection", then presses "Select" again
- **THEN** after the first press the rows, the head and part actions, "Add item", "Add part" and "Select" are as before the mode, the bar is gone, no question is asked and focus is on "Select"
- **AND** after the second press nothing is ticked

#### Scenario: web-homework/R1-S9 Another lesson or page ends the mode without a question
- **GIVEN** select mode with an item ticked
- **WHEN** the teacher opens another lesson from the tree and comes back, and in a second run leaves for the course page and comes back
- **THEN** no dialog asks anything, and the lesson page is in its normal state with nothing ticked after a new "Select"

#### Scenario: web-homework/R1-S10 An item that leaves the lesson leaves the selection
- **GIVEN** a part move whose list reload failed, so the list alert with "Try again" is shown, then select mode entered and items of two parts ticked, "Selected: 2"
- **WHEN** the teacher presses "Try again" and the list no longer holds one of those parts
- **THEN** its rows are gone and the count reads "Selected: 1"
- **AND** focus, if still on "Try again" when it goes, moves to "Cancel selection", never to `<body>`

#### Scenario: web-homework/R1-S11 Back or Forward to an item ends the mode
- **GIVEN** the lesson page at 360 CSS px where the teacher opened an item, went back to the outline with the browser's Back, entered select mode and ticked an item
- **WHEN** the teacher presses the browser's Forward, which puts `?item` in the address
- **THEN** the mode ends with no question, that item is shown as outside the mode, and after returning to the outline and pressing "Select" nothing is ticked

#### Scenario: web-homework/R1-S12 "Select" is ignored while a request holds the page
- **GIVEN** "Theory" picked in a part's picker and the create held, and in a second run a part move and its list reload held
- **WHEN** the teacher presses "Select"
- **THEN** nothing changes: the mode is not entered, no question is asked and no request is sent
- **AND** once the request has answered, "Select" enters the mode

#### Scenario: web-homework/R1-S13 The head row keeps its height, so nothing under the h1 moves
- **GIVEN** the UI language `ru`, where the five head controls may stand on several lines, and `en`, at 80rem and at 360 CSS px, with the parts request held, and in a second run failed
- **WHEN** the page loads (second run: the teacher presses "Try again"), then the teacher presses "Select" and then "Cancel selection"
- **THEN** what is under the outline head starts at the same height while loading or failed, once loaded, in select mode and after it
- **AND** while loading or failed the unseen head buttons are not visible, not focusable and not in the accessibility tree
