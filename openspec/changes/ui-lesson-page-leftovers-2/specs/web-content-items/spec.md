# Spec Delta

## MODIFIED Requirements

### Requirement: R1 Items in a part, selection and the editor pane

The lesson page SHALL show each part's items as rows under its head, the item count beside the part's name, keep the selection in the address as `?item=<id>` (`new` for an open draft, R15), and from 64rem show an editor pane: the item's head, a registered type's editor (R7, R8). A row is one button, no button inside, showing the type's short name and outline text (R7), never truncated; a draft is one more row, last in its part. Select mode (web-homework R1) sets checkboxes and focus.

#### Scenario: web-content-items/R1-S1 Each part lists its items as rows
- **GIVEN** the lesson "Greetings" with the parts "Vocabulary" (items "Hello, my name is Anna." and "Goodbye!", both theory) and "Dialogues" (no items), and the course language `en`
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** under the head of "Vocabulary" a list named "Items in “Vocabulary”" holds two rows in the order returned, each a `button` with the type icon, the short type name "Theory" and the item text, and the accessible name "Theory, " followed by the text
- **AND** no row contains a button, and each row is one tab stop
- **AND** one items request per part is sent

#### Scenario: web-content-items/R1-S2 The part head shows the item count beside the name
- **GIVEN** the parts "Vocabulary" with 12 items, "Dialogues" with 1 item and "Quiz" with none, and in a second run the UI language `ru`
- **WHEN** the teacher opens the lesson page
- **THEN** each head shows its count as muted plain text beside the name, in a sibling of the `h2`, so the heading's text is still the part title: "12 items", "1 item" and "0 items" (the space between the number and the word is U+00A0 in both languages, as in the existing count strings)
- **AND** in Russian the counts read «12 элементов», «1 элемент» and «0 элементов», and 2 reads «2 элемента»
- **AND** the count is not a live region and the head shows no badge

#### Scenario: web-content-items/R1-S3 A row shows the first non-blank line and wraps it
- **GIVEN** a part with an item whose text is "\n\nЙогурт и ёмкость: Съешьте ещё этих мягких французских булок\nSecond line" and an item whose text is one 200-letter Cyrillic word, at 360 CSS px and at 80rem and wider
- **WHEN** the teacher opens the lesson page
- **THEN** the first row shows only "Йогурт и ёмкость: Съешьте ещё этих мягких французских булок", shown as written (no Markdown) and wrapped over as many lines as it needs, never clamped or ended with an ellipsis, and the icon and the type name sit on its first line
- **AND** the second row shows the whole 200-letter word wrapped, and the page has no horizontal scroll at 360 CSS px

#### Scenario: web-content-items/R1-S4 An item of another type is shown as "Other"
- **GIVEN** a part whose items include one of the type `unregistered-type` (a code with no registry entry), and in a second run the UI language `ru`
- **WHEN** the teacher opens the lesson page
- **THEN** the row has an empty icon slot and the short type name "Other" («Другое»), and no text line when its payload holds no `text`
- **AND** choosing it opens the editor with the heading "Other item" («Другой элемент») and no body: no sunken box is drawn, since an empty box could pass for an input, and the pane shows the head alone

#### Scenario: web-content-items/R1-S5 A part whose items are loading shows "Loading…"
- **GIVEN** the items request of "Vocabulary" is held and the one of "Dialogues" answers
- **WHEN** the teacher opens the lesson page
- **THEN** the body of "Vocabulary" shows the muted text "Loading…" with `aria-busy="true"` and no rows, no count and no "Add item" button, and its head shows its actions
- **AND** "Dialogues" shows its rows and its count at once, and the page is not disabled as a whole

#### Scenario: web-content-items/R1-S6 A part whose items could not be loaded can retry
- **GIVEN** the items request of "Vocabulary" fails with a server error and the one of "Dialogues" answers
- **WHEN** the teacher opens the lesson page, and then presses "Try again" after the backend recovers
- **THEN** the body of "Vocabulary" shows an alert "The items could not be loaded." (Russian «Не удалось загрузить элементы.») with a secondary "Try again" button, no rows, no count and no "Add item", and its head shows its actions
- **AND** "Dialogues" is unaffected
- **AND** after "Try again" the rows, the count and "Add item" of "Vocabulary" are shown, and when focus was on "Try again" and was not moved to another control while the request ran, it moves to that part's "Add item"
- **AND** in a further run the teacher moves focus from "Try again" to a row of "Dialogues" while the retried request is held: after it answers, focus stays on that row

#### Scenario: web-content-items/R1-S7 An empty part shows its text and "Add item"
- **GIVEN** the items request of "Dialogues" answers an empty list
- **WHEN** the teacher opens the lesson page
- **THEN** the part shows the text "No items yet. Use the button below to add the first one." (Russian «Элементов пока нет. Добавьте первый элемент кнопкой ниже.») and then the quiet button "Add item", with no list
- **AND** its count reads "0 items" and its head shows its actions

#### Scenario: web-content-items/R1-S8 A row in its default state
- **GIVEN** a part with three items and no item selected
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** each row has the surface fill, a divider edge and no `aria-current`, the rows are the same distance apart, and the type names line up in one column

#### Scenario: web-content-items/R1-S9 A row under the pointer turns sunken
- **GIVEN** a device that can hover and a row that is not selected
- **WHEN** the pointer is over the row
- **THEN** its fill is the sunken surface, and the selected row's fill does not change on hover (R1-S11)

#### Scenario: web-content-items/R1-S10 A row being pressed shows the pressed fill
- **GIVEN** a row that is not selected
- **WHEN** the mouse button is held down on it
- **THEN** its fill is the neutral background colour, and after the button is released off the row (a release on the row chooses it, R1-S15) the row shows the hover fill again when hovered

#### Scenario: web-content-items/R1-S11 The selected row at 64rem and wider
- **GIVEN** the lesson page at 64rem and wider with a row selected
- **WHEN** the page is shown
- **THEN** that row alone has `aria-current="true"`, the accent-subtle fill, a 3px accent bar over its left edge and an accent type icon
- **AND** no other row has any of these

#### Scenario: web-content-items/R1-S12 A focused row shows the focus ring
- **GIVEN** a row that is not selected
- **WHEN** it receives keyboard focus
- **THEN** it shows the outer focus ring (`:focus-visible`), clear of the row's edge
- **AND** the ring reaches out 4px and the rows are `--space-inline` (8px) apart, so the ring clears the neighbouring row by 4px and touches nothing

#### Scenario: web-content-items/R1-S13 A focused selected row keeps its ring clear of the bar
- **GIVEN** the selected row at 64rem and wider
- **WHEN** it receives keyboard focus
- **THEN** the outer ring is shown beside the 3px bar without covering it, and the fill is unchanged

#### Scenario: web-content-items/R1-S14 Phones have no selected row
- **GIVEN** the lesson page at 360 CSS px, an item chosen and then the back button pressed (R1-S25)
- **WHEN** the outline is shown again
- **THEN** no row has `aria-current`, the accent-subtle fill, the bar or an accent icon, and no row has a hover fill

#### Scenario: web-content-items/R1-S15 Choosing a row at 64rem and wider selects it and keeps focus
- **GIVEN** the lesson page at 80rem and wider with no item selected, and the address `/teacher/courses/c1/lessons/l1`
- **WHEN** the teacher activates a row with a click, and in a second run with Enter, and in a third run with Space
- **THEN** in every run the address gets `?item=` and the item's id by replacing the history entry (the history length does not grow), the row is selected (R1-S11) and the editor pane shows the item (R1-S19)
- **AND** focus is on the row: the page focuses it after the activation (programmatic, so a click shows no ring and is not a keyboard focus source for web-content-structure/R9-S23), because Safari and Firefox on macOS do not focus a clicked button

#### Scenario: web-content-items/R1-S16 A deep link selects the item after the items load
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2`, where `i2` is an item of "Dialogues", and the items request of "Dialogues" is held
- **WHEN** the teacher opens the page at 80rem and wider, and then the request answers
- **THEN** while held (the id is found in no loaded part and a part is loading), the editor pane shows the muted text "Loading…" and no head
- **AND** once answered, the row is selected and the editor pane shows its head and body

#### Scenario: web-content-items/R1-S17 An unknown item id is dropped
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=nope`, in a second run an id that belongs to another lesson, and every items request has answered
- **WHEN** the page is shown at 80rem and wider
- **THEN** the search string is removed by replacing the history entry, no row is selected and the editor pane shows the prompt of R1-S18, with no message
- **AND** while the items of any part are still loading or have failed, the id is kept in the address, since it may belong to that part

#### Scenario: web-content-items/R1-S18 With no selection the editor pane shows a prompt
- **GIVEN** the lesson page at 64rem and wider with no item selected
- **WHEN** the page is shown
- **THEN** the editor pane shows the muted text "Select an item to open it here." (Russian «Выберите элемент в списке, чтобы открыть его здесь.») at the top of the pane, not centred, and no head
- **AND** the pane has the surface fill and a divider on its left edge

#### Scenario: web-content-items/R1-S19 A selected item shows its head and its text read-only
- **GIVEN** the second of three theory items of "Vocabulary", untitled, with the text "Hello, my name is Anna.", selected at 80rem and wider, in a course whose language is `en`
- **WHEN** the editor pane is shown
- **THEN** the head shows the muted type icon, the heading (`h2`, `tabindex="-1"`) "Theory", and the muted line "Item 2 of 3 in “Vocabulary”" (Russian «Элемент 2 из 3 в части «Лексика»»)
- **AND** below the head, in this order, the pane shows the empty field "Title (optional)", the Theory editor (web-content-items/R7) whose textarea "Text" holds "Hello, my name is Anna.", the footer of web-content-items/R8 with "Save", "Discard" and the note "Saved", and the heading "How students see it" (`h3`) over a read-only sunken box that shows the text through the shared content renderer with `lang="en"` and headings placed from level 4
- **AND** the head, the form and the box are laid out as R3-S27 and R3-S31 say for the editor's width
- **AND** the pane is named "Item" and its Up, Down and Delete buttons are specified in web-content-items/R3

#### Scenario: web-content-items/R1-S20 An item with no title is headed by its type name
- **GIVEN** an item whose `title` is null, of the type `theory`, and in a second run of an unknown type, UI language `en`, and in a third run `ru`
- **WHEN** it is selected
- **THEN** the heading reads "Theory" in the first run, "Other item" in the second and «Теория» in the third, and the same string is the name used in the button names and the delete dialog

#### Scenario: web-content-items/R1-S21 A long title wraps and is never truncated
- **GIVEN** an item with a 200-letter Cyrillic title and in a second run a 40-letter word with no spaces, at 80rem and wider
- **WHEN** the item is selected
- **THEN** the heading wraps over as many lines as it needs, the position line follows below it, and neither is truncated or ended with an ellipsis
- **AND** the editor head has no horizontal scroll, and the placement of the buttons is R3-S1 or R3-S2 by the width

#### Scenario: web-content-items/R1-S22 The item text is shown in the course language and as safe content
- **GIVEN** the UI language `en` and a theory item whose text holds `**bold**` and a formula, in a course with the instruction language `ru` and the target language `en`; in a second run a course with the instruction language `ru` and no target language; in a third run the UI language `ru` and the course request failed
- **WHEN** the item is selected
- **THEN** in the first run the Title field, the textarea and the root of the "How students see it" box carry `lang="en"` (the target language), and the type's `Editor` and `View` receive `en` as `lang`
- **AND** in the second run they carry `lang="ru"` and receive `ru` (the instruction language), and in the third run they carry the UI language `ru`
- **AND** the box renders the text as in web-content-items/R4 and R5 and holds nothing that can be typed into, and the labels, the footer and the other UI text carry the UI language

#### Scenario: web-content-items/R1-S23 The lesson page has three panes from 64rem
- **GIVEN** the lesson page at 1280 CSS px, then at 1024 CSS px
- **WHEN** the page is shown with an item selected
- **THEN** at 1280 the tree, the outline and the editor pane sit side by side, the editor pane has the rest of the width and stays in view while the outline scrolls (sticky, the height of the viewport, scrolling its own content)
- **AND** at 1024 the tree is the drawer of web-content-structure/R9-S11, and the outline and the editor pane sit side by side, with no horizontal scroll

#### Scenario: web-content-items/R1-S24 On phones a row opens the editor view
- **GIVEN** the lesson page at 360 CSS px with the outline shown
- **WHEN** the teacher taps a row
- **THEN** the address gets `?item=` and the item's id by adding a history entry, the outline is replaced by the editor view, the title bar keeps the lesson `h1` and the course parent line, and its back button is named "Back: " followed by the lesson title
- **AND** the editor view shows the head and the text (R3-S3 gives the head's placement) and focus is on the item's heading
- **AND** the editor pane and the outline are never shown together below 64rem

#### Scenario: web-content-items/R1-S25 On phones back returns to the outline and the open row
- **GIVEN** the editor view of an item opened from the outline by a tap at 360 CSS px, the tap having pushed an entry that carries the page's marker in its state
- **WHEN** the teacher presses the title bar's back button, and in a second run the browser's Back
- **THEN** in both runs the outline is shown, the `?item` search string is gone, and focus is on the row of the item that was open
- **AND** the back button goes back one history entry because the current entry carries the marker (the history length does not grow), so the browser's Forward would reopen the item

#### Scenario: web-content-items/R1-S26 A deep link on phones opens the editor view and back reaches the outline
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2` opened directly at 360 CSS px, in a second run with an item that has been deleted in another tab
- **WHEN** the items have loaded, and the teacher presses the title bar's back button
- **THEN** the editor view of the item is shown, and the back button shows the outline with `?item` removed by replacing the history entry (the entry carries no marker: a deep link has no previous entry of the page to go back to), and focus is on the row of the item that was open
- **AND** in the second run, once every part has answered, the id is unknown, so the outline is shown (R1-S17) with no message; before that the editor view shows "Loading…" (R1-S31)

#### Scenario: web-content-items/R1-S27 Items load in Russian, fit a phone and are reachable by keyboard
- **GIVEN** the UI language `ru`, a part with eight items including a 200-letter Cyrillic text and a 40-letter word, at 360 CSS px, and in a second run at 80rem and wider
- **WHEN** the teacher opens the lesson page and tabs from the top of the outline
- **THEN** the list is named «Элементы части «Лексика»», each row reads «Теория, » and its text, the short name «Теория» fits its column without clipping, and the page has no horizontal scroll at 360 CSS px
- **AND** the tab order at 80rem and wider, with the item `i2` selected as in this run, has as the first stop of the part list (after the outline head's "Rename", then its "Preview", then its "Select") the skip link "Go to the item editor", then each part's revealed actions, then its rows in order with a second such link right after the selected row (R14), then its "Add item", then the next part, and after "Add part" the editor pane's controls; with no item selected the order is the same without the two links

#### Scenario: web-content-items/R1-S28 The session ends during an items request
- **GIVEN** a logged-in teacher
- **WHEN** an items request of a part is answered with 401, and in a second run the list request after an action is
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R1-S29 A found item is shown while another part is still loading
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2`, where `i2` is an item of "Vocabulary", the items request of "Vocabulary" answered and the one of "Dialogues" held, at 80rem and wider
- **WHEN** the page is shown
- **THEN** the row of `i2` is selected and the editor pane shows its head and body, not "Loading…"
- **AND** "Dialogues" shows its own "Loading…" and the id stays in the address

#### Scenario: web-content-items/R1-S30 An id that cannot be resolved while a part failed is kept
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i9`, where `i9` is in no loaded part, every items request answered and the one of "Dialogues" failed, at 80rem and wider, and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** at 80rem and wider the editor pane shows the prompt of R1-S18 and the id stays in the address, with no row selected
- **AND** at 360 CSS px the editor view is shown with the title bar's back button named "Back: " followed by the lesson title and the same prompt text as its body, and the back button leads to the outline (replacing the entry, as in R1-S26)
- **AND** after "Try again" of "Dialogues" brings its items, an `i9` found there is selected, and one not found is dropped (R1-S17)

#### Scenario: web-content-items/R1-S31 The phone editor view shows "Loading…" while the id is unresolved and a part loads
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=i2` opened at 360 CSS px with the items request of the part holding `i2` held
- **WHEN** the page is shown
- **THEN** the editor view shows the title bar with the back button named "Back: " followed by the lesson title and the muted text "Loading…" as its body, no head
- **AND** once the request answers, the head and the body of the item are shown, and the back button works while loading

#### Scenario: web-content-items/R1-S32 A part created after the page loaded shows no items and "Add item"
- **GIVEN** the lesson page with a loaded part and the teacher adds a part "Quiz" (web-content-structure/R10), the exact-URL mock answering 500 for any items request of the new part
- **WHEN** the new part appears
- **THEN** it shows the empty text of R1-S7, the count "0 items", its actions (web-content-structure/R9-S18) and "Add item", and no items request is sent for it

#### Scenario: web-content-items/R1-S33 A renamed or moved part keeps its items and its selected item
- **GIVEN** the item B of "Vocabulary" selected at 80rem and wider
- **WHEN** the teacher renames "Vocabulary" to "Words" (web-content-structure/R11), and in a second run moves it down
- **THEN** its rows, count and the selection are unchanged, the position line reads "Item 2 of 3 in “Words”" after the rename, and no items request is sent for the part
- **AND** `?item` is unchanged

#### Scenario: web-content-items/R1-S34 Deleting the part that holds the selected item clears the selection
- **GIVEN** the item B of "Vocabulary" selected at 80rem and wider, and the part delete dialog of "Vocabulary" (web-content-structure/R12) confirmed with 204
- **WHEN** the part leaves the list
- **THEN** `?item` is removed by replacing the history entry, no row is selected and the editor pane shows the prompt of R1-S18
- **AND** the delete dialog's text "The part and everything in it are deleted. This cannot be undone." stays true, the items of the part being deleted with it

#### Scenario: web-content-items/R1-S35 A selected row pressed keeps its fill, a hovered focused row shows the ring
- **GIVEN** the selected row at 80rem and wider on a device that can hover, and a second row that is not selected
- **WHEN** the mouse button is held down on the selected row, and in a second run the second row is focused by keyboard with the pointer over it
- **THEN** in the first run the selected row keeps the accent-subtle fill and the bar (as under hover, R1-S11)
- **AND** in the second run the row shows the outer focus ring on the sunken hover fill

#### Scenario: web-content-items/R1-S36 Back after the window was narrowed decides by the entry's marker
- **GIVEN** the lesson page at 1024 CSS px with an item chosen by a row (the entry replaced, no marker, R1-S15), and in a second run an item chosen by a tap at 360 (the entry pushed, with the marker), then the window widened to 1100 and narrowed again
- **WHEN** the window is narrowed below 64rem (1024 to 768 in the first run) so that the editor view is shown, and the teacher presses the title bar's back button
- **THEN** in the first run the entry has no marker, so the back button replaces it with the outline address (the history length does not grow), the outline is shown, `?item` is gone, focus is on the row that was open, and the page does not leave the lesson page for the course page
- **AND** in the second run the entry still carries the marker, so the back button goes back one entry to the outline, as in R1-S25
- **AND** an entry replaced by a later choice of a row at 64rem and wider carries no marker

#### Scenario: web-content-items/R1-S37 On phones a tapped row focuses the item heading after a picker or a move alert
- **GIVEN** the lesson page at 360 CSS px with the outline shown and a part with items whose "Add item" was pressed, so its inline panel is open (R2-S7); in a second run a failed move (R3-S11) whose alert was shown in the editor view, and the back button then pressed to the outline
- **WHEN** the teacher taps a row of that part
- **THEN** in both runs the editor view of the tapped item is shown as in R1-S24 and focus is on the item's heading, not on `<body>`

#### Scenario: web-content-items/R1-S38 An items request answered 404 reloads the parts list
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, and "Words" deleted in another tab after the parts list answered, so the first items request of "Words" answers 404 `NOT_FOUND`; in a second run the items of "Words" failed with 500, so its alert "The items could not be loaded." with "Try again" is shown (R1-S6), and "Words" then deleted in another tab; in a third run the same with the alert of R3-S12 left by a failed list request after a move; in a fourth run the second run with the whole lesson deleted in another tab, so the parts request answers 404 as well
- **WHEN** the teacher opens the lesson page, and in the second to fourth runs presses "Try again" of "Words", which answers 404 `NOT_FOUND`
- **THEN** in the first three runs the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its alert, and the message "This part no longer exists. The list has been updated." is shown above the list as an alert, as in R3-S28
- **AND** in the second and third runs focus, which was on "Try again", is on the head of "Dialogues", the next part (else the previous part's head, else "Add part")
- **AND** in the fourth run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`
- **AND** in no run is a "Try again" left that can never succeed
- **AND** in a further run of the first, the items request of "Words" is held while the parts are shown and focus is on a button of the head of "Words" (web-content-structure/R9-S19): after the 404, focus is on the head of "Dialogues", the next part (else the previous part's head, else "Add part"), never on `<body>`; focus on a control that stays on the page stays where it is
- **AND** in one more such run the parts request after the 404 is held too, and focus is moved onto the head of "Words" only while it is held: when it answers, focus is on the head of "Dialogues" likewise, never on `<body>`
- **AND** in one more such run the items request of "Words" is held, the lesson tree is shown and focus is on the link of the part "Words" in it: after the 404 the link leaves with the part and focus is on the head of "Dialogues" (else the previous part's head, else "Add part"), never on `<body>`
- **AND** in one more such run, between 64rem and 80rem with the drawer open and focus on the link of "Words" in it, the drawer stays open and focus is on the link of the current lesson in the drawer, since the part heads behind a modal drawer cannot take focus
- **AND** in one more such run "Words" and "Dialogues" are both deleted before their first items requests answer, with focus on the tree link of "Words": once both have left, focus is on the head of "Vocabulary", the nearest part still there
- **AND** in one more such run nothing has focus when the 404 arrives (focus is on `<body>`): the page focuses no head and does not scroll to one

#### Scenario: web-content-items/R1-S39 A part found gone by a create or an items request drops the selection of its item
- **GIVEN** at 80rem and wider the items of "Dialogues" failed (so an id found in no part would be kept, R1-S30), "Words" deleted in another tab, and the item X of "Words" selected with `?item` naming X; in a second run the items A and X of "Words" with A selected, the move of A held, and X then chosen by a row press (R3-S29)
- **WHEN** the teacher picks "Theory" in the picker of "Words", so the create answers 404 and the parts list no longer holds "Words" (R2-S27), and in the second run the move of A answers 404 and the items request of "Words" after it answers 404 too (R3-S28)
- **THEN** in both runs `?item` is removed by replacing the history entry, no row is selected and the editor pane shows the prompt of R1-S18, as when a part action finds the part gone (R1-S34)
- **AND** the id is dropped although "Dialogues" failed, since X belonged to the part that left
- **AND** when X has unsaved changes (web-content-items/R8; typed after the row press, or during the create), "Words" leaves the outline as above, but the editor pane shows the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still naming X and focus on "Close item", and "Close item" then drops the selection and the id as above and moves focus to the head of the part after "Words", as in web-content-items/R3-S28 (else the previous part's head, else "Add part"), never to `<body>`

#### Scenario: web-content-items/R1-S40 An open draft is one more row, last in its part, and is not counted
- **GIVEN** the part "Vocabulary" with two theory items and a draft open in it (R15-S1) at 80rem and wider, and the course language `en`
- **WHEN** the lesson page is shown
- **THEN** the list "Items in “Vocabulary”" holds three rows, the two saved rows in the order returned and the draft's row last, and no other draft row exists on the page
- **AND** the draft's row is a `button` with no button inside, showing the type icon, the entry's short name "Stub" as any row does, and the muted text "Not saved yet" in place of an outline text, wrapped and never truncated, with the accessible name "Stub, Not saved yet"
- **AND** the draft's row alone has `aria-current="true"` and the selected look of R1-S11 (the accent-subtle fill, the 3px bar, the accent icon), and no saved row is selected
- **AND** the part's count reads "2 items": it counts saved items only, and the head's count is not a live region

#### Scenario: web-content-items/R1-S41 `?item=new` with no draft is an unknown id
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=new` opened directly at 80rem and wider, in a second run after a reload with a draft open, in a third run reached by the browser's Forward, and in a fourth run opened at 360 CSS px; every items request has answered
- **WHEN** the page is shown
- **THEN** the id is dropped as R1-S17 says: the search string is removed by replacing the history entry, no row is selected and the pane shows the prompt of R1-S18 (at 360 CSS px the outline is shown), with no message and no question
- **AND** the word `new` is no item id, since item ids are UUIDs, so it never selects an item

#### Scenario: web-content-items/R1-S42 A part found gone by its rename keeps the unsaved changes of its item
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, an item X of "Words" open with its title and text typed and unsaved, and "Words" deleted in another tab; in a second run X has no unsaved changes
- **WHEN** the teacher presses "Rename" of "Words" and submits the dialog, so the rename answers 404 `NOT_FOUND`
- **THEN** in both runs the dialog closes, "Words" leaves the outline and "This part no longer exists. The list has been updated." is shown above the list as an alert
- **AND** in the first run the editor pane shows the state of web-content-items/R8-S19 with the typed title and text kept, `?item` still names X and focus is on "Close item"; "Close item" sends no request, shows no second alert, clears the selection and `?item` and moves focus to the head of "Dialogues" (else the previous part's head, else "Add part"), never to `<body>`
- **AND** in the second run `?item` is removed by replacing the history entry, the editor pane shows the prompt of R1-S18 and focus is on the head of "Dialogues", as in web-content-structure/R11-S5

#### Scenario: web-content-items/R1-S43 "Close item" after a list answer removed the row or the part focuses the nearest one left
- **GIVEN** at 80rem and wider the parts "Vocabulary", "Words" and "Dialogues" with every items request answered, the items A, B, C and D of "Words", B open with its title typed and unsaved, the alert "The items could not be loaded." with "Try again" above the rows of "Words" after a failed list request (R3-S12), and B deleted in another tab
- **WHEN** the teacher presses "Try again", the answer no longer holds B, so the editor shows the state of R8-S19, and the teacher then presses "Close item"
- **THEN** no request is sent by "Close item", the selection and `?item` are cleared, and focus is on the row of C, the next row of the order last shown that is still listed, never on `<body>`
- **AND** when the answer holds only A and D, focus is on the row of D; when it holds only A, on the row of A, the nearest previous row still listed; when it holds no item, on "Add item" of "Words"
- **AND** in a further run the window is narrowed to 360 CSS px before "Close item" is pressed: the outline is then shown with focus on the same target
- **AND** in a further run the state of R8-S19 came from a Save answered 404, with the row of B kept, and the answer of "Try again" then no longer holds B: "Close item" acts as R8-S20 says, except that focus goes to the row of C by the rule above, not to the first row
- **AND** in further runs a parts list answer (the "Try again" of the alert of web-content-structure/R12-S8) no longer holds "Words": "Close item" moves focus to the head of "Dialogues", the next part still listed; when "Dialogues" is gone too, to the head of "Vocabulary"; when no part is left, to "Add part"; never to `<body>`
- **AND** in a further run the parts answer removes "Words" after the state of R8-S19 came from a Save answered 404: after "Close item" focus is likewise on the head of "Dialogues" (else the previous part's head, else "Add part"), the selection and `?item` are cleared, no request is sent and no alert "This part no longer exists" is shown

#### Scenario: web-content-items/R1-S44 A create in the part takes the alert "This item no longer exists" away
- **GIVEN** at 80rem and wider the alert "This item no longer exists. The list has been updated." above the rows of "Vocabulary" (R3-S13)
- **WHEN** the teacher picks "Theory" in the picker of "Vocabulary" and the create answers 201
- **THEN** the alert is gone, the new item is the last row, selected and focused as in R2-S14, and "Item added." is announced, with nothing announced for the alert that left
- **AND** the first Save of a draft of "Vocabulary" answered 201 (R15, R16) takes the alert away likewise
- **AND** when the create answers 500, the alert stays above the rows and the picker shows its banner (R2-S16)
- **AND** a create in "Dialogues" leaves the alert of "Vocabulary" where it is

#### Scenario: web-content-items/R1-S45 The next items list answer of the part takes the alert "This item no longer exists" away
- **GIVEN** at 80rem and wider the items A, B and C of "Vocabulary", the move of B answered 404, the list request that followed answered without B, and the alert "This item no longer exists. The list has been updated." still shown above the rows after that answer
- **WHEN** the teacher selects C, presses "Up", and the move and the items request of "Vocabulary" after it answer 200
- **THEN** the alert is gone, with no other message and no announcement for it
- **AND** when that items request fails with 500, the alert is replaced by "The items could not be loaded." with "Try again" (R3-S12)
- **AND** an items list answer of another part leaves the alert of "Vocabulary" where it is

#### Scenario: web-content-items/R1-S46 The editor keeps focus and the caret when the window crosses 64rem
- **GIVEN** the lesson page at 1100 CSS px with a theory item, its text holding no media, open and focus in its field "Title (optional)", the caret in the middle of the typed text; in a second run the same started at 1000 CSS px
- **WHEN** the window is narrowed to 1000 CSS px, and in the second run widened to 1100 CSS px
- **THEN** in both runs focus is on the field "Title (optional)" of the editor, which holds the same typed text with the caret at the same place, never on `<body>`
- **AND** in these two runs no request is sent and no dialog opens
- **AND** in further runs, in both directions, focus stays on the same control: the textarea "Text" with the same text range selected; the "Left" field of the second pair of a matching item, not of the first; the head's "Up" and "Delete"; the editor's heading; and "Close item" in the state of R8-S19

#### Scenario: web-content-items/R1-S47 A control that the switch removes hands focus to the Title field
- **GIVEN** an audio item open at 1100 CSS px with "Replace" pressed and focus on "Keep the current audio"
- **WHEN** the window is narrowed to 1000 CSS px, so the editor is shown again without that button
- **THEN** focus is on the field "Title (optional)", never on `<body>`
- **AND** in a second run a numeric item with two questions has the dialog "Remove question 2?" open with focus on "Keep question": after the switch the dialog is gone, both questions are still there, and focus is on the field "Title (optional)"

#### Scenario: web-content-items/R1-S48 Focus outside the editor stays where it is across 64rem
- **GIVEN** an item open at 1100 CSS px and focus on the link "Skip to main content", which the page has at both widths; in a second run the same started at 1000 CSS px
- **WHEN** the window is narrowed to 1000 CSS px, and in the second run widened to 1100 CSS px
- **THEN** focus stays on that link: the page moves no focus to a control of the editor

#### Scenario: web-content-items/R1-S49 A dialog open across 64rem keeps its focus
- **GIVEN** an item with unsaved changes at 1100 CSS px and the "Discard changes?" dialog open with focus in it
- **WHEN** the window is narrowed to 1000 CSS px
- **THEN** the dialog stays open with focus in it, and closing it places focus as R8-S11 says

### Requirement: R8 Saving an item, leaving with unsaved changes and the student preview

A registered type's editor SHALL keep changes only on Save: a footer with Save, Discard and a status note; Save of a saved item sends one `PATCH`; a draft's footer is R15 and R16. A failure keeps the typed title and text unless the session ended or the lesson is gone. Leaving unsaved changes in ways the page controls SHALL ask "Discard changes?" first unless the action confirms itself or the item is gone. A "How students see it" box SHALL show the type's `View` over `project(draft)`.

#### Scenario: web-content-items/R8-S1 The footer of an editor with no unsaved changes
- **GIVEN** a selected theory item with no unsaved changes at 80rem and wider, UI language `en`, and in a second run `ru`
- **WHEN** the editor is shown
- **THEN** after the type's editor a footer holds the primary button "Save" («Сохранить»), the secondary button "Discard" («Сбросить»), natively disabled, and the muted note "Saved" («Сохранено») with the `check` icon
- **AND** the note is not a live region and has no `role`
- **AND** the tab order in the pane after the head's buttons is the Title field, the textarea, "Save" (the disabled "Discard" is skipped), then the links and scroll regions inside the "How students see it" box
- **AND** this is the footer of a saved item: the footer of a draft keeps "Discard" enabled and the note "Not saved yet" (web-content-items/R15-S2, R17-S1)

#### Scenario: web-content-items/R8-S2 Typing makes the changes unsaved and the head keeps the saved state
- **GIVEN** a theory item saved with the title "Greetings" and the text "Hello", with no unsaved changes
- **WHEN** the teacher types "!" at the end of the text, in a second run changes the title to "Hi", and in a third run types "!" and deletes it again
- **THEN** in the first two runs the note reads "Unsaved changes" («Есть несохранённые изменения») with no icon, and "Discard" is enabled
- **AND** in the third run the note reads "Saved" again and "Discard" is disabled, since the title and the text equal the saved ones (an empty Title field equals a saved title that is null)
- **AND** in every run the head's heading reads "Greetings" and the item's row shows "Hello": the head and the row show the saved state, not the typed one

#### Scenario: web-content-items/R8-S3 Save sends one PATCH and shows its busy state
- **GIVEN** a theory item with the version 3, its title "Greetings" changed to "Hi" and its text "Hello" changed to "Hello!", and the `PATCH` held; in a second run the Title field emptied; in a third run the UI language `ru`, a course whose target language is `ru`, the title changed to «Немного теории» and the text to «Падежи: **ёж** и $x^2$»
- **WHEN** the teacher presses "Save", and presses it again while the request is held
- **THEN** when the `Editor`'s check finds nothing (R7-S15), exactly one `PATCH /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}` is sent, with the body `{"version": 3, "title": "Hi", "payload": {"text": "Hello!"}}`, in the second run `"title": null`, and in the third run exactly `{"version": 3, "title": "Немного теории", "payload": {"text": "Падежи: **ёж** и $x^2$"}}`, every letter as typed (ё kept, nothing escaped or transliterated)
- **AND** while it is held "Save" reads "Saving…" («Сохранение…») with `aria-busy="true"`, is natively disabled and keeps its width, the note keeps its text "Unsaved changes" («Есть несохранённые изменения») with no second "Saving…", "Discard" is natively disabled, and no status is announced
- **AND** the Title field and the textarea stay editable while it is held

#### Scenario: web-content-items/R8-S4 Save with no unsaved changes still sends
- **GIVEN** a theory item with the version 3, no title, the text "Hello" and no unsaved changes
- **WHEN** the teacher presses "Save" and the `PATCH` answers 200 with the version 4
- **THEN** one `PATCH` with `{"version": 3, "title": null, "payload": {"text": "Hello"}}` was sent, the note reads "Saved", and the next Save sends `"version": 4`

#### Scenario: web-content-items/R8-S5 A successful Save
- **GIVEN** the Save of R8-S3 pressed with focus on "Save" and answered 200 with the item whose title is "Hi", text "Hello!" and version 4; in a second run the title typed as "  Hi  " and answered as "Hi"; in a third run the teacher moves focus to the textarea while the request is held; in a fourth run the third run of R8-S3 (UI language `ru`, course language `ru`) answered 200 with the title «Немного теории», the text «Падежи: **ёж** и $x^2$» and the version 4
- **WHEN** the answer arrives
- **THEN** the note reads "Saved" with the `check` icon, "Discard" is disabled, and "Save" reads "Save" and is enabled, with focus on it in the first two runs and in the fourth, and in the textarea in the third
- **AND** the hidden status "Changes saved." («Изменения сохранены.») is announced through the page's status region, with no visible success banner
- **AND** the head's heading reads "Hi", the item's row shows "Hello!", the next Save sends `"version": 4`, and in the second run the Title field shows "Hi" as answered
- **AND** in the fourth run the heading reads «Немного теории», the Title field and the textarea hold «Немного теории» and «Падежи: **ёж** и $x^2$» exactly, the row shows «Падежи: **ёж** и $x^2$» as written (no Markdown, R1-S3), and after the preview delay the box (`lang="ru"`) shows «Падежи: ёж и» with «ёж» in bold followed by the drawn formula

#### Scenario: web-content-items/R8-S6 Typing while a Save runs keeps the new text unsaved
- **GIVEN** a theory item with the version 3 whose text "Hello" was changed to "Hello!", the `PATCH` held, and the teacher typing "?" at the end of the text while it is held
- **WHEN** the `PATCH` answers 200 with the version 4 and the text "Hello!"
- **THEN** the textarea holds "Hello!?", the note reads "Unsaved changes", and the head and the row show the saved "Hello!"
- **AND** "Discard" was natively disabled while the `PATCH` was held, the typing included, and is enabled once the answer arrives
- **AND** the next Save sends `{"version": 4, "title": null, "payload": {"text": "Hello!?"}}`

#### Scenario: web-content-items/R8-S7 Save and the other item requests exclude each other
- **GIVEN** B of the items A, B and C of "Vocabulary" selected at 80rem and wider with unsaved changes; in a first run the `PATCH` of B held; in a second run a move of B held
- **WHEN** in the first run the teacher presses "Up", "Down" and "Delete" in the editor head and "Add item" of any part, and in the second run presses "Save"
- **THEN** in the first run no request besides the held `PATCH` is sent and no dialog or picker opens; in the second run no `PATCH` is sent and the draft stays
- **AND** the head's buttons are not disabled by the guard, so focus is not lost, as R3-S26 says

#### Scenario: web-content-items/R8-S8 Moves and list reloads keep the draft
- **GIVEN** B of the items A, B and C of "Vocabulary" with the version 3, the title "Greetings" and the unsaved text "Hello!"; in a second run the list request after a move failed, so the alert of R3-S12 with "Try again" is shown; in a third run B then saved in another tab with the title "Welcome" and the text "Hello there", so it holds the version 4; in a fourth run B with no unsaved changes, focus in the textarea, and B saved in another tab as in the third run
- **WHEN** the teacher presses "Down" and the move and the list request after it answer, B keeping its version; in the second run presses "Try again" and the list answers
- **THEN** in the first three runs the textarea still holds "Hello!", the note reads "Unsaved changes", no "Discard changes?" dialog opened, and after the move the head reads "Item 3 of 3 in “Vocabulary”"
- **AND** in the first two runs the next Save sends `"version": 3` and succeeds
- **AND** in the third run the head's heading reads "Welcome" and B's row shows "Hello there", the saved state (R8-S2), while the editor keeps "Hello!"; the next Save still sends `"version": 3`, the version the typed text was based on, so the other tab's change is not replaced unseen: it answers 409 and the conflict of R8-S15 follows
- **AND** in the fourth run the editor follows the listed item: the Title field holds "Welcome", the textarea "Hello there", the note reads "Saved", focus stays in the textarea, and the next Save sends `"version": 4`

#### Scenario: web-content-items/R8-S9 Delete with unsaved changes opens only its own dialog
- **GIVEN** B of the items A, B and C with unsaved changes
- **WHEN** the teacher presses "Delete", activates "Keep item", presses "Delete" again and confirms "Delete item"
- **THEN** each press of "Delete" opens the delete dialog of R3-S14 and no "Discard changes?" dialog, and "Keep item" closes it with the draft kept
- **AND** the confirmed delete removes the item as R3-S17 says, the unsaved changes going with it with no further question

#### Scenario: web-content-items/R8-S10 Discard asks before it drops the changes
- **GIVEN** a theory item saved with the title "Greetings" and the text "Hello", its title changed to "Hi" and its text to "Hello!", UI language `en`, in a second run `ru`, and in a third run at 360 CSS px
- **WHEN** the teacher presses "Discard"
- **THEN** a modal dialog "Discard changes?" («Сбросить изменения?») opens with the text "The unsaved changes to this item will be lost." («Несохранённые изменения этого элемента будут потеряны.») and the buttons "Keep editing" («Продолжить редактирование») first and the danger "Discard changes" («Сбросить изменения») second, stacked on phones
- **AND** focus is on "Keep editing" and no request is sent

#### Scenario: web-content-items/R8-S11 "Keep editing" and Escape keep the changes
- **GIVEN** the dialog of R8-S10 opened by "Discard"
- **WHEN** the teacher activates "Keep editing", and in a second run presses Escape
- **THEN** the dialog closes, the Title field holds "Hi" and the textarea "Hello!", the note reads "Unsaved changes", and focus is on "Discard"
- **AND** in a third run the window crosses 64rem while the dialog is open (1100 to 1000 CSS px), so the control that opened it has left the page: "Keep editing" and Escape put focus on the Title field, else on the editor's heading, never on `<body>`; the same fallback holds for every opener of the dialog (R8-S17, R8-S22 to R8-S26, R8-S37)

#### Scenario: web-content-items/R8-S12 "Discard changes" returns to the saved version
- **GIVEN** the dialog of R8-S10 opened by "Discard"
- **WHEN** the teacher activates "Discard changes"
- **THEN** the dialog closes, the Title field holds "Greetings" and the textarea "Hello", the preview shows "Hello", the note reads "Saved", "Discard" is disabled, and focus is on the Title field
- **AND** no request is sent and the next Save sends the same version as before

#### Scenario: web-content-items/R8-S13 Errors at the title are shown at the Title field per code
- **GIVEN** the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "title", "code": "TOO_LONG"}]` after a title of 201 characters; in a second run `INVALID_FORMAT` after the title "!!!"; in a third run `INVALID_TYPE`; in a fourth and a fifth run the first two again with the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the Title field is marked invalid as web-client R30 says, the message reading "The title is too long: at most 200 characters." in the first run, "Use at least one letter or digit in the title." in the second, "This value is not valid. Check it." in the third, «Название слишком длинное: не больше 200 символов.» in the fourth (the space between the number and the word is U+00A0) and «Добавьте в название хотя бы одну букву или цифру.» in the fifth
- **AND** focus is on the Title field, the typed title and text stay, no banner is shown, and the textarea is not marked invalid
- **AND** the client sent the 201-character title as typed: it checks no title length itself

#### Scenario: web-content-items/R8-S14 A failure that names no shown field is a banner in the footer
- **GIVEN** a theory item with unsaved changes and the `PATCH` answered 500; in a second run a network error; in a third run 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload", "code": "INVALID_FORMAT"}]`; in a fourth run `[{"field": "version", "code": "REQUIRED"}]`; in a fifth run 400 `MALFORMED_REQUEST` with no `errors`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"` is shown at the top of the footer region, above the note and the buttons (below 64rem in the page flow directly above the sticky footer and scrolled into view, R8-S32), reading "Something went wrong. Please try again." in the first two runs, "Some of the entered values are not valid." in the third and the fourth, and "The request could not be understood." in the fifth
- **AND** the typed title and text stay, no field is marked invalid, the note reads "Unsaved changes", and "Save" is enabled with its idle label and focus on it
- **AND** the next press of "Save" removes the banner as the request starts and sends the request again

#### Scenario: web-content-items/R8-S15 A version conflict keeps the typed text and says what happened
- **GIVEN** the item B of "Vocabulary" opened at the version 3, its title "Greetings" changed to "Hi" and its text "Hello" changed to "Hello!", and B then saved in another tab with the title "Welcome" and the text "Hello there", so it holds the version 4
- **WHEN** the teacher presses "Save", the `PATCH` answers 409 `VERSION_CONFLICT`, and the list request of "Vocabulary" sent after it answers
- **THEN** one `GET .../parts/{partId}/items` is sent after the 409, and a danger banner with `role="alert"`, placed as R8-S14 says, reads "This item was changed after you opened it, for example in another tab or on another device. Save again to replace that change with your text, or load the saved version." («Этот элемент изменили после того, как вы его открыли, например в другой вкладке или на другом устройстве. Сохраните ещё раз, чтобы заменить те изменения вашим текстом, или загрузите сохранённую версию.»), followed by the secondary buttons "Save again" («Сохранить ещё раз») and "Load saved version" («Загрузить сохранённую версию»)
- **AND** the Title field still holds "Hi" and the textarea "Hello!", the note reads "Unsaved changes", and focus is on "Save"
- **AND** once the list has answered, the head's heading reads "Welcome" and B's row shows "Hello there", the saved state, while the editor keeps the typed title and text
- **AND** while the list request runs, "Save", "Save again" and "Load saved version" send nothing (the item request guard of R3-S26)

#### Scenario: web-content-items/R8-S16 "Save again" replaces the other change
- **GIVEN** the conflict of R8-S15 after the list answered with B at the version 4
- **WHEN** the teacher presses "Save again", and in a second run the footer's "Save"
- **THEN** in both runs the `Editor`'s check runs first (R7-S15; when it finds errors no `PATCH` is sent) and, when it finds nothing, one `PATCH` is sent with `{"version": 4, "title": "Hi", "payload": {"text": "Hello!"}}`, and on its 200 with the version 5 the banner is gone, the note reads "Saved", the head reads "Hi", the row shows "Hello!", "Changes saved." is announced and focus is on "Save"
- **AND** the change made in the other tab is replaced: a later list request holds B with the title "Hi", the text "Hello!" and the version 5
- **AND** when that `PATCH` answers 409 again (a third change meanwhile), the banner of R8-S15 is shown again and the list is requested again
- **AND** while that `PATCH` runs the banner is gone (it clears as a Save starts, R8-S14), the footer's "Save" reads "Saving…" with `aria-busy="true"`, and after any answer focus is on "Save" (after a 404 on "Close item", R8-S19), never on `<body>`, although the pressed "Save again" has left the page

#### Scenario: web-content-items/R8-S17 "Load saved version" asks first and then shows the stored version
- **GIVEN** the conflict of R8-S15 after the list answered with B at the version 4
- **WHEN** the teacher presses "Load saved version", activates "Keep editing", presses "Load saved version" again and activates "Discard changes"
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 and sends nothing, and "Keep editing" closes it with the banner and the typed title and text kept and focus on "Load saved version"
- **AND** "Discard changes" shows the stored title "Welcome" and text "Hello there" in the editor and the preview, the banner is gone, the note reads "Saved", focus is on the Title field, and the next Save sends `"version": 4`

#### Scenario: web-content-items/R8-S18 The list request after a conflict fails or no longer holds the item
- **GIVEN** the conflict of R8-S15 with the list request after the 409 answered 500; in a second run the list answering without B, B having been deleted in another tab
- **WHEN** the answer arrives, and in the first run the teacher then presses "Try again" and the list answers with B at the version 4
- **THEN** in the first run the banner keeps its text, adds "The saved version could not be loaded." («Не удалось загрузить сохранённую версию.») and shows the secondary button "Try again" («Повторить попытку») in place of "Save again" and "Load saved version", and the typed title and text stay
- **AND** after "Try again" answers, the banner is that of R8-S15 with "Save again" and "Load saved version", and focus, which was on "Try again", is on "Save again"
- **AND** in the second run the editor shows the state of R8-S19: the item no longer exists

#### Scenario: web-content-items/R8-S19 Saving an item that was deleted in another tab
- **GIVEN** the item B of "Vocabulary" with unsaved changes at 80rem and wider, B deleted in another tab, so the `PATCH` answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"`, placed as R8-S14 says, reads "This item no longer exists, so the changes cannot be saved. Copy the text if you need it." («Этого элемента больше нет, поэтому изменения нельзя сохранить. Скопируйте текст, если он вам нужен.»), followed by the secondary button "Close item" («Закрыть элемент»), and "Save" and "Discard" are no longer shown
- **AND** the Title field and the textarea keep the typed title and text, which can be selected and copied, the row of B stays until the item is closed, and focus is on "Close item"
- **AND** the Title field and the textarea stay editable (the `Editor` contract has no read-only state), the note reads "Unsaved changes", and choosing another item, a guarded link or the phone back control from this state asks "Discard changes?" as R8-S22 to R8-S26 say, while "Close item" does not (R8-S20)
- **AND** while this state is shown, Enter in the Title field sends nothing: no `PATCH` is sent, the banner stays and focus stays in the Title field

#### Scenario: web-content-items/R8-S20 "Close item" leaves through the gone path
- **GIVEN** the banner of R8-S19 at 80rem and wider; in a second run at 360 CSS px in the editor view; in a third run with "Vocabulary" itself deleted in another tab
- **WHEN** the teacher presses "Close item"
- **THEN** no "Discard changes?" dialog opens, and the item leaves as web-content-items/R3-S13 says: the alert "This item no longer exists. The list has been updated." above the rows, the row removed, the selection and `?item` cleared, the list requested again, and focus on the next row, else the previous row, else that part's "Add item"
- **AND** in the second run the outline is shown as R3-S23 says, and in the third run the part leaves the outline as R3-S28 says
- **AND** when the state of R8-S19 was entered by one of the page's own gone paths with unsaved changes (the clauses of web-content-items/R1-S39, R3-S13, R3-S23 and R3-S28), where the alert, the row or part removal and the list request have already happened, "Close item" shows no second alert, removes nothing and sends no request: it only clears the selection and `?item` and places focus as that scenario says

#### Scenario: web-content-items/R8-S21 The session ends during a Save
- **GIVEN** a logged-in teacher with unsaved changes in an item
- **WHEN** the `PATCH`, and in a second run the list request after a 409, is answered with 401
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R8-S22 Choosing another item with unsaved changes asks first
- **GIVEN** at 80rem and wider the rows A, B and C of "Vocabulary" and B open with unsaved changes; in a second run B open with none
- **WHEN** the teacher presses the row of C, activates "Keep editing", presses the row of C again and activates "Discard changes"; in a further run presses the row of B itself
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 with `?item` still naming B, and "Keep editing" closes it with B open, its draft kept and focus on the row of C
- **AND** after "Discard changes" C is selected as R1-S15 says, with `?item` naming C and focus on the row of C, and choosing B again shows its saved title and text
- **AND** in the second run the press selects C at once with no dialog, and a press on the row of the open item B opens no dialog and keeps the draft

#### Scenario: web-content-items/R8-S23 "Add item" with unsaved changes asks before the picker opens
- **GIVEN** at 80rem and wider B of "Vocabulary" open with unsaved changes and no picker open; in a second run the create answering 500; in a third run the "Add item" of the part "Dialogues" pressed
- **WHEN** the teacher presses "Add item", activates "Keep editing", presses the same "Add item" again, activates "Discard changes" and then picks "Theory"
- **THEN** the first press opens the "Discard changes?" dialog of R8-S10 and no picker: "Add item" keeps `aria-expanded="false"` and nothing is sent, so no dialog ever sits over an open picker; "Keep editing" closes the dialog with B's draft kept and focus on that "Add item"
- **AND** "Discard changes" drops B's unsaved changes (B shows its saved title and text, the note reads "Saved") and the picker opens as R2-S2 says with focus on its entry, and its close rules are those of R2-S8 to R2-S11; picking "Theory" sends the `POST` of R2-S13, and on its 201 the new item is appended, selected and its Title field focused as R2-S14 says
- **AND** in the second run the banner of R2-S16 is shown in the panel with focus on "Theory", and B stays selected with its saved title and text
- **AND** a press of "Add item" while B has no unsaved changes opens the picker at once, as R2 says

#### Scenario: web-content-items/R8-S24 A tree link to another lesson asks first
- **GIVEN** B open with unsaved changes at 80rem and wider with the tree shown, and in a second run at 1024 CSS px with the tree in its drawer
- **WHEN** the teacher activates the tree link of another lesson, and in a third run the link of a part of another lesson; then "Keep editing"; then the same link again and "Discard changes"
- **THEN** each activation opens the "Discard changes?" dialog and the address does not change, and "Keep editing" closes it with B's draft kept and focus on the pressed link
- **AND** after "Discard changes" the other lesson opens as web-content-structure says today (its address and its focus), and the unsaved changes are gone
- **AND** the tree link of a part of the same lesson only brings that part's head into view, as today: no dialog, and B stays open with its draft
- **AND** a Cmd-click, Ctrl-click or middle click on the link of another lesson opens it in a new browser tab as today: no dialog opens, the link's default action is not prevented, and B stays open with its draft

#### Scenario: web-content-items/R8-S25 Rail links and the profile menu's "Profile" ask first
- **GIVEN** B open with unsaved changes at 80rem and wider, and in a second run at 360 CSS px with the tab bar
- **WHEN** the teacher activates a rail link to another page (the courses link), and in a third run the item "Profile" of the profile menu; then "Keep editing"; then the same link again and "Discard changes"
- **THEN** each activation opens the "Discard changes?" dialog and the address does not change, and "Keep editing" closes it with the draft kept and focus on the pressed rail link, or on the profile menu button when the menu item was chosen (the menu has closed)
- **AND** after "Discard changes" the link's page opens with focus where that page puts it today
- **AND** a language choice in the profile menu changes the UI language with no dialog and keeps the draft
- **AND** a Cmd-click, Ctrl-click or middle click on a rail link or on "Profile" opens the page in a new browser tab as today: no dialog opens, the link's default action is not prevented, and the draft stays
- **AND** when the window crosses 64rem while the dialog is open, so the rail and the tab bar swap and the pressed link has left the page, "Keep editing" and Escape put focus on the Title field, else the editor's heading (R8-S11)
- **AND** "Log out" in the profile menu asks as R8-S37 says

#### Scenario: web-content-items/R8-S26 The phone back control asks first
- **GIVEN** at 360 CSS px the editor view of B, opened by a tap from the outline, with unsaved changes
- **WHEN** the teacher presses the title bar's back button, activates "Keep editing", presses the back button again and activates "Discard changes"
- **THEN** the first press opens the "Discard changes?" dialog and the editor view stays, and "Keep editing" closes it with the draft kept and focus on the back button
- **AND** after "Discard changes" the outline is shown as R1-S25 says, with focus on the row of B

#### Scenario: web-content-items/R8-S27 Closing or reloading the tab with unsaved changes
- **GIVEN** B open with unsaved changes after the teacher typed in it; in a second run B with none; in a third run B after a successful Save
- **WHEN** the browser tab is closed or reloaded
- **THEN** in the first run the page cancels the `beforeunload` event, so the browser shows its own leave prompt and the page shows no dialog of its own
- **AND** in the second and third runs nothing is asked and the tab closes or reloads at once

#### Scenario: web-content-items/R8-S28 Browser Back and Forward are not asked
- **GIVEN** at 80rem and wider B open with unsaved changes, chosen by a row press after the teacher came from the course page (the entry was replaced); in a second run at 360 CSS px the editor view of B opened by a tap, with unsaved changes
- **WHEN** the teacher uses the browser's Back (on phones the same as the system back), and in the second run then the browser's Forward
- **THEN** no "Discard changes?" dialog opens and the unsaved title and text are lost without a question: in the first run the browser leaves the lesson page for the course page; in the second run the outline is shown as R1-S25 says, and Forward reopens B with its saved title and text and the note "Saved"
- **AND** no item is ever shown with the unsaved title or text of another item (follow-up issue #666 adds a question for these ways)

#### Scenario: web-content-items/R8-S29 The "How students see it" box
- **GIVEN** a selected theory item whose text holds a heading, a list and `$x^2$`, at 80rem and wider
- **WHEN** the editor is shown
- **THEN** the heading "How students see it" («Как это увидят ученики», an `h3`) is followed by a box with the sunken surface that shows the text through the Theory `View` (the shared content renderer of R4 and R5) in the reading size, with its headings from level 4 and the formula drawn
- **AND** the box is not a live region, holds no field, and sends no request

#### Scenario: web-content-items/R8-S30 The preview follows the typing after a short pause
- **GIVEN** the item of R8-S29 with the text "Hello" and focus in the textarea
- **WHEN** the teacher types " **bold**" with one key every 50 ms and then stops; in a second run types ` $\frac{1$`; in a third run empties the textarea
- **THEN** the box still shows "Hello" while the keys come, and about 300 ms after the last key it shows "Hello bold" with "bold" in bold, while focus stays in the textarea
- **AND** in the second run, after the pause, the unfinished formula is shown as web-content-items/R5-S9 shows a formula that cannot be drawn, and the page, the textarea and the footer keep working
- **AND** in the third run the box shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.»)

#### Scenario: web-content-items/R8-S31 Long input stays inside the editor and the preview
- **GIVEN** a theory text of 20000 characters holding a 300-letter word with no break and a code line of 400 characters, and a title of 200 letters with no space, at 360 CSS px and at 1280 CSS px
- **WHEN** the text and the title are pasted and the preview has updated
- **THEN** at both widths the page has no horizontal scroll: the Title field scrolls its own line, the textarea wraps the long word and scrolls its own content, and the preview box wraps the word and scrolls the code line inside itself as web-content-items/R6 says
- **AND** the footer stays in view (R8-S32) and "Save" can be reached and pressed

#### Scenario: web-content-items/R8-S32 The footer stays in view
- **GIVEN** a selected theory item whose textarea is taller than the visible part of the editor, at 1280x800, and in a second run at 360x800 with the tab bar
- **WHEN** the teacher scrolls the editor (the page on phones) through the form, and moves focus into the Title field and the textarea
- **THEN** at 1280 the footer stays at the bottom of the pane's visible area with a divider on its top edge while the form passes under it, takes its place in the flow at the form's end, and never covers the "How students see it" box
- **AND** at 360 the footer stays directly above the tab bar, with its note on its own line above "Save" and "Discard", which share the width
- **AND** a focused field is never entirely hidden behind the footer or the tab bar
- **AND** in a third run at 360x640 with the UI language `ru` the Save answers 409 (R8-S15), and in a fourth run 404 (R8-S19): the banner is not inside the sticky footer but in the page flow directly above it, after the type's editor, and it is scrolled into view when it appears; the sticky footer keeps its two lines (the note and the buttons), so it never grows with the banner, and the textarea can be scrolled to, focused and copied from
- **AND** from 64rem every footer banner sits at the top of the footer region, above the note and the buttons (R8-S14)

#### Scenario: web-content-items/R8-S33 On phones the type's name stands above the preview
- **GIVEN** at 360 CSS px the editor view of a theory item, UI language `en`, and in a second run `ru`
- **WHEN** the editor view is shown
- **THEN** below the head it shows, in one column, the Title field, the textarea, the footer, the muted small line "Theory" («Теория», the entry's full name), then the heading "How students see it" («Как это увидят ученики») and the box
- **AND** from 64rem there is no type-name line
- **AND** in the second run every text of the editor, the footer, the dialog and the banners is Russian and the page has no horizontal scroll

#### Scenario: web-content-items/R8-S34 The new strings exist in both languages and the limit message stays
- **GIVEN** `en.json` and `ru.json`, read by a bundle test
- **WHEN** the keys of the editor, the footer, the dialog, the banners and the field messages of design.md "Copy" are read
- **THEN** each exists in both bundles with a non-empty text, the busy label "Saving…" («Сохранение…») ends with the single character "…" and differs between the languages, and every Russian number and unit is joined by U+00A0
- **AND** `errors.ITEM_LIMIT_REACHED` keeps its text "You have reached the item limit for this part." («Достигнут предел числа элементов в этой части.») and its banner in the picker (R2-S17); no other message for it is added

#### Scenario: web-content-items/R8-S35 Leaving while a Save runs asks, and a late answer only updates the row
- **GIVEN** at 80rem and wider the items A, B and C of "Vocabulary", B open with the version 3 and its text "Hello" changed to "Hello!", "Save" pressed and the `PATCH` held; in a second run at 360 CSS px the editor view of B, opened by a tap, with the same Save held
- **WHEN** the teacher presses the row of C (in the second run the title bar's back button) and activates "Discard changes", and the `PATCH` then answers 200 with the version 4 and the text "Hello!"; in further runs it answers 409 `VERSION_CONFLICT`, 500, 400 `VALIDATION_FAILED` at `payload.text`, or 404 `NOT_FOUND`
- **THEN** the press opens the "Discard changes?" dialog of R8-S10, since the changes count as unsaved until the Save answers 200, and "Discard changes" leaves as R8-S22 (C selected, focus on the row of C) or R8-S26 (the outline, focus on the row of B) says
- **AND** on the 200 only B's row changes: it shows "Hello!", and choosing B again shows the title and text of the answer with the note "Saved" and a next Save sending `"version": 4`; nothing is announced, no banner is shown and focus stays where the leave put it
- **AND** in the further runs with 409, 500 and 400 the answer is dropped: no banner, no field error, no list request and no focus change, and the open item or the outline is unchanged; a 401 still runs the session-ended flow of web-auth R6 (R8-S21)
- **AND** in the further run with 404, B not having been opened again, B's row leaves "Vocabulary" and the count reads "2 items", with no banner, no alert above the rows, nothing announced (in select mode the count aside, R8-S38) and no list request; the selection, `?item` and the open item are unchanged, and focus stays where it is unless it is on B's row (R8-S38), as it is in the second run
- **AND** the same holds for the list request after a 409 when the teacher leaves while it runs: its answer only updates the rows
- **AND** "Keep editing" in place of "Discard changes" keeps B open, and the answer then acts on B as R8-S5 and R8-S14 to R8-S19 say
- **AND** in a further run the `PATCH` answers (200, 409, 500 or 404, one per run) while the "Discard changes?" dialog opened by the press is still open: the answer acts on B as R8-S5 and R8-S14 to R8-S19 say (its row, its version, its note, its banner) but moves no focus while the dialog is open, and neither does the answer of the list request that follows a 409 (R8-S15, R8-S18), so focus stays in the dialog; the dialog stays open, and "Keep editing" and "Discard changes" then act as R8-S11 and R8-S22 (R8-S26 in the second run) say

#### Scenario: web-content-items/R8-S36 Deleting the part that holds the open item takes its unsaved changes with it
- **GIVEN** at 80rem and wider B of "Vocabulary" open with unsaved changes
- **WHEN** the teacher deletes "Vocabulary" through its delete dialog (web-content-structure/R12) and the delete answers 204
- **THEN** no "Discard changes?" dialog opens, before or after the part's own dialog, whose text "The part and everything in it are deleted. This cannot be undone." already covers the item
- **AND** the selection is cleared as web-content-items/R1-S34 says, and the unsaved changes go with the part with no further question

#### Scenario: web-content-items/R8-S37 Log out with unsaved changes asks first
- **GIVEN** B open with unsaved changes at 80rem and wider, and in a second run at 360 CSS px with the tab bar; in a third run the logout request failing with 500 (web-auth/R4-S3)
- **WHEN** the teacher chooses "Log out" in the profile menu, activates "Keep editing", chooses "Log out" again and activates "Discard changes"
- **THEN** the first choice opens the "Discard changes?" dialog of R8-S10 and sends no logout request, and "Keep editing" closes it with the draft kept and focus on the profile menu button (the menu has closed)
- **AND** after "Discard changes" the logout of web-auth/R4 runs: one logout request is sent and the login page is shown as web-auth/R4-S1 says
- **AND** in the third run the page stays with the translated error of web-auth/R4-S3 and focus on the profile menu button, and the editor still holds the typed title and text with the note "Unsaved changes": the draft is dropped only when the page actually leaves, so the next guarded way out asks again

#### Scenario: web-content-items/R8-S38 A late 404 that removes the focused row moves focus to a neighbouring row
- **GIVEN** at 360 CSS px the items A, B and C of "Vocabulary", the Save of B held, B deleted in another tab, and the outline shown after the back button and "Discard changes", with focus on the row of B
- **WHEN** the `PATCH` answers 404 `NOT_FOUND`
- **THEN** the row of B leaves, the count reads "2 items", and focus is on the row of C, the next row, never on `<body>`, with no banner, no announcement and no list request
- **AND** when B is the last row, focus is on the row of A, the previous one; when B is the only item, the part shows the empty text of R1-S7 with "0 items" and focus is on its "Add item"
- **AND** in a further run at 80rem and wider the teacher chose C, discarding B's changes, and then moved focus back to the row of B: the 404 removes the row and moves focus to the row of C likewise, with C still selected
- **AND** in further runs at 80rem and wider the items are A, B, C and D, gap-fill except the theory item C, and the teacher pressed "Select" while the Save was held, discarding B's changes, ticked B and left focus on its checkbox: the 404 removes the row and moves focus to the checkbox of D, the next enabled one of the part, past the disabled one of C; when no later checkbox of the part is enabled, to that of A, the previous enabled one; when the part has no other enabled checkbox, to "Cancel selection"; never to `<body>`
- **AND** in these runs the count goes from "Selected: 1" to "Selected: 0", which the live region may say; nothing else is announced

#### Scenario: web-content-items/R8-S39 A late 404 changes nothing when the same item is open again
- **GIVEN** at 80rem and wider the Save of B held and B deleted in another tab, the teacher having chosen C, discarding B's changes, and then B again, so B is open with its saved title and text
- **WHEN** the `PATCH` of the left Save answers 404 `NOT_FOUND`
- **THEN** nothing changes: the row of B stays, B stays selected with `?item` naming it, no banner is shown, nothing is announced and focus does not move
- **AND** the next Save of B answers 404 and shows the state of R8-S19

### Requirement: R21 The Preview link in the outline head and the way back

The outline head of the lesson page SHALL show a link "Preview" (Russian «Посмотреть») right of "Rename", wherever "Rename" is shown (web-content-structure R20-S12 to R20-S14), to `.../lessons/{lessonId}/preview`, a teachers-only page. A plain click with unsaved changes SHALL ask "Discard changes?" first (R8). The preview SHALL have a link "Back: " and the lesson title to the lesson page; each move SHALL focus the `h1` it opens. Select mode (web-homework R1) hides "Preview".

#### Scenario: web-content-items/R21-S1 The link sits right of "Rename" in the quiet button look
- **GIVEN** the lesson "Greetings" (id `l1`) of the course `c1` loaded, UI language `en`, at 80rem and wider, and in a second run at 1024 CSS px
- **WHEN** the lesson page is shown
- **THEN** in both runs the outline head's row under the `h1` holds, in this order and left-aligned, the button "Rename" and a link with the `eye` icon and the word "Preview", named "Preview: Greetings", `--space-button-gap` apart on the same row, followed by the quiet button "Select" (web-homework R1)
- **AND** the link is an `a` element with the address `/teacher/courses/c1/lessons/l1/preview` and no `button` stands in for it, and the page holds exactly one such link
- **AND** it has the look of the quiet button: transparent, text colour, weight 600, `--control-height` high, the hover fill `--color-surface-sunken` only where the device can hover, and the global focus ring whole and not clipped by the head

#### Scenario: web-content-items/R21-S2 The link appears and disappears exactly where "Rename" does
- **GIVEN** the course, lessons and parts requests held, in a second run the parts request failing with a server error, in a third run the lessons request failing, in a fourth run the lesson not found (web-content-structure/R9-S6), and in a fifth and sixth run the loaded page at 360 CSS px, in the outline view and in the editor view (`?item` naming an item)
- **WHEN** the teacher opens the lesson page
- **THEN** while the requests are held and in the second and third runs there is no "Preview" link, and the row's space stays kept as web-content-structure/R20-S14 says; once "Try again" has loaded the page, "Rename", "Preview" and "Select" fill the kept row with nothing under the `h1` moving
- **AND** in the fourth run there is no "Preview" link and no kept row
- **AND** at 360 CSS px the first row under the title bar of the outline view holds "Rename", "Preview" and "Select" with every label shown (never icon-only), and the editor view has no "Preview" link

#### Scenario: web-content-items/R21-S3 The tab order is "Rename", then "Preview", then the skip link
- **GIVEN** the lesson page at 80rem and wider with an item selected, no unsaved changes, UI language `en`
- **WHEN** the teacher tabs forward from the lesson tree into the outline head, and in a second run presses Shift+Tab from the skip link "Go to the item editor"
- **THEN** the order is the tree, "Rename", "Preview", "Select", then the skip link of R1-S27 and the part list; Shift+Tab from "Preview" goes to "Rename"
- **AND** Enter on the focused "Preview" opens the preview page without a page reload, and "Preview" is one tab stop

#### Scenario: web-content-items/R21-S4 A click opens the preview and moves focus to its heading
- **GIVEN** the lesson page of "Greetings" in the course "English B1" with no unsaved changes, in a second run the preview address opened directly and then reloaded, and in a third run the preview address opened with a router state whose `title` is an empty string and in a fourth run one whose `title` is not a string
- **WHEN** the teacher presses "Preview", and in the second run the page loads
- **THEN** in the first run the address is `/teacher/courses/c1/lessons/l1/preview`, no page reload happens, the link passed the router state `{title: "Greetings", courseTitle: "English B1"}` so the `h1` reads "Greetings" at once, and focus is on the `h1`
- **AND** in the second run the `h1` reads "Lesson" (Russian «Урок») until the lesson list has answered and then reads "Greetings", and the load moves no focus
- **AND** in the third and fourth runs the router state title is ignored: the `h1` reads "Lesson" until the lesson list has answered and then "Greetings"

#### Scenario: web-content-items/R21-S5 A plain click with unsaved changes asks "Discard changes?" first
- **GIVEN** an item B open with unsaved changes at 80rem and wider, in a second run an open draft (R15), in a third run a Save of B in flight (R8-S10)
- **WHEN** the teacher presses "Preview" with a plain click or Enter, then presses "Keep editing", then presses "Preview" again and "Discard changes"
- **THEN** each press opens the "Discard changes?" dialog of R8-S10 with its existing copy and the address does not change, and "Keep editing" closes it with the draft or typed values kept and focus on "Preview"
- **AND** after "Discard changes" the preview page opens as R21-S4 says and the unsaved changes are gone, so the lesson page opened again shows the saved item
- **AND** with no unsaved changes no dialog opens and the preview opens at once
- **AND** below 64rem "Preview" is only in the outline view, which has no unsaved changes (the title bar's back button asks first and discards, R8-S26, and the browser's Back loses the unsaved change with no question, R8-S28), so the link opens the preview at once there

#### Scenario: web-content-items/R21-S6 A modified click opens the saved version in a new tab with no dialog
- **GIVEN** an item B open with unsaved changes at 80rem and wider
- **WHEN** the teacher clicks "Preview" with Cmd, with Ctrl, with Shift or with Alt held, and in a further run with the middle button
- **THEN** in every run no dialog opens, the link's default action is not prevented, the browser opens the address in its own way (a new tab or window), and the first tab keeps B with its unsaved changes
- **AND** the preview opened this way shows the saved version of B, not the typed one (R22-S1)

#### Scenario: web-content-items/R21-S7 Only a teacher reaches the preview, and a session end is handled
- **GIVEN** a logged-in student, a logged-in admin and a signed-out visitor, one at a time, a teacher whose "Try again" on the preview page gets 401, and a teacher whose session has ended before the first load, so the first request of the page answers 401
- **WHEN** each opens `/teacher/courses/c1/lessons/l1/preview`, and the first teacher presses "Try again"
- **THEN** the student and the admin go where the guard sends their role, the visitor goes to the login page, and no lesson, parts or items request is sent
- **AND** in both teacher runs the 401 shows the login page with the translated "your session has ended" message (web-auth R6), and no lesson content or lesson title stays on the page

#### Scenario: web-content-items/R21-S8 A wide screen shows the back link above the heading
- **GIVEN** the preview page of "Greetings" in the course "English B1" at 1024 CSS px and wider, UI language `en`, and the lesson page open before it with `?item=i2`
- **WHEN** the preview page has loaded
- **THEN** a link "Back: Greetings" to `/teacher/courses/c1/lessons/l1` stands above the `h1` at `--text-base`, with no `?item` in its address, and no title-bar back button is shown
- **AND** pressing it opens the lesson page at the address without `?item`, with focus on the lesson page's `h1`, and the selection of `i2` and any discarded draft are not restored
- **AND** the browser's Back button from the preview returns to the address that was open before it, `?item=i2` included

#### Scenario: web-content-items/R21-S9 A phone shows the title bar back button
- **GIVEN** the preview page of "Greetings" in the course "English B1" at 360 CSS px with the tab bar, UI language `en`, and in a second run at 1023 CSS px
- **WHEN** the preview page has loaded
- **THEN** the title bar holds a back button named "Back: Greetings" to `/teacher/courses/c1/lessons/l1`, the muted parent line "English B1" and the `h1` "Greetings", and the wide back link is not shown, so never both
- **AND** pressing the back button opens the lesson page's outline view with focus on the `h1`
- **AND** while the lesson list and the course are not yet answered and no router state came (the page opened directly), the back button is named "Back: Lesson" («Назад: Урок») and the parent line reads "Course" («Курс»), the lesson page's own rule (the loaded value first, the router state only while the request is unanswered, else the generic name); once the requests answer they read the lesson title and the loaded course title, and when the course request failed with a server error the parent line stays "Course"

#### Scenario: web-content-items/R21-S10 The link and the way back read in Russian and the head row fits a phone
- **GIVEN** the UI language `ru`, the lesson "Приветствия" with a 200-letter title without spaces in a second run, at 80rem and wider, at 360 CSS px and at 320 CSS px, and in a run at 360 CSS px in `en`
- **WHEN** the lesson page and the preview page are shown
- **THEN** the head row reads «Переименовать», «Посмотреть» and «Выбрать», the link is named «Посмотреть: Приветствия», and the back link and the phone back button read «Назад: Приветствия»
- **AND** at 360 and 320 CSS px in both languages all labels are shown and the row wraps rather than clipping or truncating a label, the page has no horizontal scroll, and no control overlaps another

#### Scenario: web-content-items/R21-S11 The loaded lesson title replaces an old title from the router state
- **GIVEN** the preview page opened by "Preview" while the lesson was named "Old", the lesson renamed to "New" in another tab, and the preview tab then reloaded, so the router state still holds "Old", with the course, lessons and parts requests held; in a second run at 360 CSS px
- **WHEN** the three requests answer
- **THEN** the `h1` reads "Old" while they are held and "New" once they have answered, and the back link (in the second run the title bar's back button) is then named "Back: New", with the loaded course title as the parent line
- **AND** the change of the heading is not announced and moves no focus
- **AND** when the course or the parts request fails with 500 and the lessons request answers, the `h1` reads "New" likewise
- **AND** when the lessons request fails with 500, the `h1` keeps "Old"
