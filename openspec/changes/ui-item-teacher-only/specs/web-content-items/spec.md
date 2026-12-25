# Spec Delta

## ADDED Requirements

### Requirement: R23 A teacher hides an item from students and sees which items are hidden
The head of a saved item SHALL end with the checkbox "Hidden from students", ticked for a hidden item. A change SHALL send at once `PUT` or `DELETE` `.../items/{itemId}/teacher-only` under the page's one item guard, and the page SHALL show what the server confirmed. A hidden item SHALL carry a badge with text in its row and head, and SHALL NOT be tickable in select mode.

#### Scenario: web-content-items/R23-S1 A saved item of any type has the checkbox as the last row of its head
- **GIVEN** the lesson page at 80rem and wider, UI language `en`, with a part holding the theory item A and an item X of a type with no registry entry, neither hidden
- **WHEN** A is selected, and in a second run X
- **THEN** in both runs the last row of the editor head is an unticked checkbox named "Hidden from students", after the buttons "Up", "Down", "Delete" and "Move" and before the form of A (X has none)
- **AND** the head and the row have no badge, the "How students see it" section of A has no line about hiding, and nothing but the page's loading requests is sent
- **AND** with no item selected, and while the selected item is still loading, there is no checkbox

#### Scenario: web-content-items/R23-S2 A draft has no checkbox until its first Save
- **GIVEN** an open draft of a type with no starting payload (R15-S1), filled so that it can be saved
- **WHEN** the draft is shown, and the teacher then presses "Save" and the create answers 201
- **THEN** while the item is a draft, also while its Save is held, its head has no checkbox and no badge and its row no badge
- **AND** after the answer the head has the checkbox, unticked, with no badge

#### Scenario: web-content-items/R23-S3 An item that is gone has no checkbox and no badge in its head
- **GIVEN** the hidden item B selected with unsaved changes at 80rem and wider, B deleted in another tab, and in a second run B not hidden
- **WHEN** the teacher presses "Save", the `PATCH` answers 404 `NOT_FOUND` and the editor shows the state of R8-S19
- **THEN** in both runs the head has no checkbox and no badge, and nothing in the pane can send a `teacher-only` request

#### Scenario: web-content-items/R23-S4 Ticking the checkbox hides the item
- **GIVEN** the part "Vocabulary" with the theory items "Hello, Anna" and "Goodbye", neither hidden, the first selected at 80rem and wider, UI language `en`
- **WHEN** the teacher ticks "Hidden from students" and the `PUT` answers 200 with `teacherOnly` true
- **THEN** exactly one request was sent: a `PUT` to the item's `teacher-only` path with no body
- **AND** the box is ticked, the editor head shows under its position line a badge with the text "Hidden from students", and the row shows the same badge on its own line under the type and the text
- **AND** the row's accessible name is "Theory, Hello, Anna, Hidden from students", and the row "Goodbye" is unchanged
- **AND** the "How students see it" section keeps its box and adds the line "Students do not see this item while it is hidden."
- **AND** the page's hidden status says "The item is hidden from students.", the page moves no focus (a box pressed by keyboard keeps it), and the part's count still reads "2 items"
- **AND** when "Goodbye" is then chosen and hidden too, the status is empty as soon as the box is pressed and says the sentence again after the answer

#### Scenario: web-content-items/R23-S5 Unticking the checkbox shows the item again
- **GIVEN** the hidden theory item "Hello, Anna" selected, so its box is ticked
- **WHEN** the teacher unticks it and the `DELETE` answers 200 with `teacherOnly` false
- **THEN** exactly one request was sent: a `DELETE` to the item's `teacher-only` path with no body
- **AND** the box is unticked, the badges of the head and the row and the line under "How students see it" are gone, and the row's accessible name is "Theory, Hello, Anna"
- **AND** the page's hidden status says "The item is no longer hidden." and the page moves no focus (a box pressed by keyboard keeps it)

#### Scenario: web-content-items/R23-S6 An item that is already hidden is marked when the page loads
- **GIVEN** a part whose items answer holds the hidden theory item "Hello, Anna", the theory item "Goodbye" that is not hidden, and a hidden item of a type with no registry entry and no `text`
- **WHEN** the teacher opens the lesson page with `?item` naming the first
- **THEN** the rows of the two hidden items show the badge and have the accessible names "Theory, Hello, Anna, Hidden from students" and "Other, Hidden from students", and the row "Goodbye" has no badge
- **AND** the box of the selected item is ticked, its head shows the badge and "How students see it" the line of R23-S4, with no `PUT` or `DELETE` sent

#### Scenario: web-content-items/R23-S7 While the call runs the box shows the request and the marker the confirmed state
- **GIVEN** a selected item that is not hidden, with its `PUT` held, and in a second run a hidden item with its `DELETE` held
- **WHEN** the teacher presses the checkbox
- **THEN** the box shows the requested state (ticked in the first run, unticked in the second), "Saving…" stands beside it, and the box is not disabled; when it was pressed by keyboard it keeps focus
- **AND** the checkbox's accessible name stays "Hidden from students", "Saving…" not being part of it
- **AND** the badges of the head and the row and the line under "How students see it" still show the state before the press
- **AND** when the answer arrives "Saving…" goes and they show the state of the answer

#### Scenario: web-content-items/R23-S8 A second press while the call runs sends nothing
- **GIVEN** a selected item that is not hidden and its `PUT` held, and in a second run a hidden item and its `DELETE` held
- **WHEN** the teacher presses the checkbox twice in quick succession and then once more
- **THEN** exactly one request has been sent, and the box still shows the state the first press asked for
- **AND** after the answer the box, the badges and the row show the answered state and no further request follows

#### Scenario: web-content-items/R23-S9 Other item and part requests are ignored while the call runs
- **GIVEN** a selected item with a typed change in "Title" and its `PUT` held
- **WHEN** the teacher presses "Save", presses Enter in "Title", presses "Up", "Down", "Delete" and "Move" of the editor head, "Add item", "Add part", "Up", "Rename" and "Delete" of a part head, and "Select"
- **THEN** no further request is sent, no dialog and no picker opens and select mode is not entered
- **AND** the typed title stays with the note "Unsaved changes", and "Save" does not show its busy state
- **AND** after the answer "Save" sends its `PATCH`

#### Scenario: web-content-items/R23-S10 A press while another request runs sends nothing
- **GIVEN** the lesson page at 80rem and wider with an item selected, and, one per run, a held request: its Save, its move "Down", the items request after the delete of another item (the teacher having then chosen this one), the items request after "Move" took it to another part, a create picked in "Add item", a part move, and the "Try again" of another part's items
- **WHEN** the teacher presses the checkbox of the selected item
- **THEN** no `PUT` or `DELETE` of `teacher-only` is sent, the box keeps its state and no "Saving…" is shown beside it
- **AND** after the held request has answered, a press sends one request

#### Scenario: web-content-items/R23-S11 Success keeps unsaved title and text and does not send them
- **GIVEN** a theory item at version 1 with a title and a text typed and not saved; in a second run the footer banner of a failed Save shown; in a third the conflict banner of R8-S15 shown
- **WHEN** the teacher ticks the checkbox and the `PUT` answers 200
- **THEN** the `PUT` had no body, the typed title and text stay, the note reads "Unsaved changes", the head and the row show the saved title and text with the badge, and the banner of the second and third runs stays
- **AND** in the first run "Save" then sends a `PATCH` with `version` 1 and the typed title and text, and no `teacherOnly`; it answers 200, "Changes saved." is announced and the item keeps its badge

#### Scenario: web-content-items/R23-S12 A failure keeps unsaved title and text
- **GIVEN** a theory item with a title and a text typed and not saved, not hidden
- **WHEN** the teacher ticks the checkbox, the `PUT` answers 500 and the list requested after it holds the item unchanged
- **THEN** the typed title and text stay with the note "Unsaved changes", and nothing of them was sent
- **AND** the next "Save" sends the `PATCH` with the version the draft was based on and answers 200

#### Scenario: web-content-items/R23-S13 An item in a homework cannot be hidden
- **GIVEN** a selected item that is in a homework not yet completed, so the `PUT` answers 409 `ITEM_IN_HOMEWORK`, UI language `en`
- **WHEN** the teacher ticks the checkbox
- **THEN** an alert "This item is in a homework that is not completed, so it cannot be hidden. You can hide it once the homework is completed." is shown directly under the checkbox, and the checkbox is described by it (`aria-describedby`)
- **AND** the box is unticked, the page moves no focus (a box pressed by keyboard keeps it), no badge is shown, nothing is announced and no items list is requested
- **AND** in one further run a second press removes the alert as it sends its `PUT`; in another, choosing another item and then this one again shows no alert

#### Scenario: web-content-items/R23-S14 The head shows one alert, of the latest press
- **GIVEN** the item of R23-S13 with its alert shown, between two other items; in a second run the alert of a failed move (R3-S11) shown
- **WHEN** the teacher presses "Down" in the first run, and the checkbox in the second
- **THEN** in each run the earlier alert is gone as soon as the press is made, also before the new request answers

#### Scenario: web-content-items/R23-S15 A server error or a lost connection, and the item is unchanged
- **GIVEN** a selected item that is not hidden whose `PUT` answers 500, in a second run whose `PUT` fails with no answer, and in a third a hidden item whose `DELETE` answers 500, and the items list of the part, held, then holding the item as before
- **WHEN** the teacher presses the checkbox
- **THEN** after the failure the part's items are requested once, and "Saving…" stays while that request is held
- **AND** after it answers, the box shows the listed state, an alert "Something went wrong. Please try again." is shown directly under the checkbox, the badges are as before the press, nothing is announced and the page moves no focus (a box pressed by keyboard keeps it)

#### Scenario: web-content-items/R23-S16 A failed answer whose change did happen counts as a success
- **GIVEN** a selected item that is not hidden whose `PUT` fails with no answer, and in a second run a hidden item whose `DELETE` answers 500, and the items list then holding the item in the requested state
- **WHEN** the teacher presses the checkbox and the list answers
- **THEN** the box, the badges and the row show the requested state, the page's hidden status says "The item is hidden from students." (in the second run "The item is no longer hidden."), and no alert is shown

#### Scenario: web-content-items/R23-S17 The list after a failure fails too
- **GIVEN** a selected item that is not hidden, its `PUT` answering 500 and the items list after it answering 500, and in a second run the same for a hidden item and its `DELETE`
- **WHEN** the teacher presses the checkbox
- **THEN** the box returns to the last confirmed state, the badges are as before, and the alert "Something went wrong. Please try again." is shown under the checkbox
- **AND** the part's rows stay, with the alert "The items could not be loaded." and "Try again" above them (R3-S12)

#### Scenario: web-content-items/R23-S18 The list after a failure no longer holds the item
- **GIVEN** the items A, B and C, B selected and deleted in another tab, its `PUT` answering 500: in the first run with unsaved changes and in the second with none the items list no longer holds it, and in a third run, with no unsaved changes, the items list answers 404 and the parts list no longer holds the part
- **WHEN** the teacher ticks the checkbox and the answers arrive
- **THEN** in the first two runs exactly one items request of the part was sent, the row of B is removed with the alert "This item no longer exists. The list has been updated." above the rows, and no alert of the checkbox is shown
- **AND** in the first run the editor shows the state of R8-S19 with the typed text kept, no checkbox and focus on "Close item"
- **AND** in the second run `?item` is removed, the editor pane shows the prompt of R1-S18 and focus is on the row of C, the next row (else the previous row, else "Add item")
- **AND** in the third run the part leaves with "This part no longer exists. The list has been updated." and focus on the next part's head, as R3-S28 says

#### Scenario: web-content-items/R23-S19 The session ends during the call
- **GIVEN** a logged-in teacher with an item selected
- **WHEN** the `PUT` or the `DELETE` answers 401, one per run
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown, with no error text of the checkbox and no items request

#### Scenario: web-content-items/R23-S20 A refused call returns the box
- **GIVEN** a selected item that is not hidden, the `PUT` answering 403 `FORBIDDEN`, and the check of who is logged in answering the same teacher
- **WHEN** the teacher ticks the checkbox
- **THEN** once that check has answered, the box is unticked, the alert "Something went wrong. Please try again." is shown under it, and no items list is requested

#### Scenario: web-content-items/R23-S21 The item no longer exists
- **GIVEN** the selected item B of the items A, B, C, with no unsaved changes, already deleted in another tab, and in a second run B hidden
- **WHEN** the teacher presses the checkbox and the call answers 404 `NOT_FOUND`
- **THEN** the alert "This item no longer exists. The list has been updated." is shown above the rows of the part, the row of B is removed, `?item` is removed, the pane shows the prompt of R1-S18 and the items are requested again, as R3-S13 says
- **AND** focus is on the row of C, the next row (else the previous row, else "Add item")

#### Scenario: web-content-items/R23-S22 The item with unsaved changes no longer exists
- **GIVEN** the selected item B with unsaved changes, deleted in another tab
- **WHEN** the teacher ticks the checkbox and the `PUT` answers 404 `NOT_FOUND`
- **THEN** the editor shows the state of R8-S19: the typed title and text are kept, "Close item" has focus, `?item` still names B, and the head has no checkbox
- **AND** the row of B is removed with the alert of R3-S13 above the rows, as after a move (R3-S13)

#### Scenario: web-content-items/R23-S23 The part of the item no longer exists
- **GIVEN** an item of the part "Words" selected with no unsaved changes, "Words" deleted in another tab, so the `PUT` and the items request of "Words" after it answer 404; in a second run the whole lesson deleted, so the parts request answers 404 too
- **WHEN** the teacher ticks the checkbox
- **THEN** in the first run "Words" leaves the outline with "This part no longer exists. The list has been updated." and focus on the next part's head, as R3-S28 says
- **AND** in the second run the lesson not-found state of web-content-structure/R9-S6 is shown with focus on its `h1`

#### Scenario: web-content-items/R23-S24 A success for an item that was left only updates its row
- **GIVEN** the items A and B, neither with unsaved changes, A selected at 80rem and wider and its `PUT` held; in a second run the editor view of A at 360 CSS px, left for the outline with the back button while the `PUT` is held
- **WHEN** the teacher chooses B (first run) and the `PUT` then answers 200
- **THEN** in the first run B stays selected, its box unticked with no "Saving…", and a press on it while A's call still ran sent nothing
- **AND** in both runs the row of A gets its badge, nothing is announced and focus does not move

#### Scenario: web-content-items/R23-S25 A failure for an item that was left shows nothing
- **GIVEN** A selected with its `PUT` held, B chosen meanwhile, and A still in the part's list
- **WHEN** the `PUT` answers 409 `ITEM_IN_HOMEWORK`, in a second run 403 `FORBIDDEN` (the teacher still logged in), and in a third 500
- **THEN** in every run B stays selected and no alert of the checkbox is shown, for B or for A when A is chosen again
- **AND** only in the third run the part's items are requested again, and A's row shows the listed state

#### Scenario: web-content-items/R23-S26 A 404 for an item that was left removes its row and keeps the selection
- **GIVEN** A, already deleted in another tab, selected with its `PUT` held, and B chosen meanwhile
- **WHEN** the `PUT` answers 404 `NOT_FOUND`
- **THEN** the row of A is removed with the alert of R3-S13 above the rows and the items are requested again, B stays selected and focus stays on the row of B, as R3-S29 says

#### Scenario: web-content-items/R23-S27 Back on the item before the answer it is shown as if never left
- **GIVEN** the `PUT` of A held, B chosen, and then A chosen again
- **WHEN** the call then answers 200, and in a second run 409 `ITEM_IN_HOMEWORK`
- **THEN** before the answer the box of A is ticked with "Saving…" beside it
- **AND** after a 200 the badge is shown and "The item is hidden from students." is announced; after the 409 the box is unticked with the alert of R23-S13

#### Scenario: web-content-items/R23-S28 After the page is left or the lesson is gone the answer changes nothing
- **GIVEN** the `PUT` of an item held: in the first run the teacher leaves for the course page, and in the second the lesson is shown as not found because a parts list request, pressed "Try again" before the tick, answers 404
- **WHEN** the `PUT` then answers 500
- **THEN** in both runs no items list is requested and nothing is announced
- **AND** in the second run the not-found state and its focus stay

#### Scenario: web-content-items/R23-S29 A hidden item keeps its badge when it is moved or edited
- **GIVEN** the hidden item A with the items of the parts "Vocabulary" and "Dialogues" shown
- **WHEN** the teacher presses "Down", in a second run moves A to "Dialogues" with "Move", and in a third changes its title and presses "Save", each answering with `teacherOnly` true
- **THEN** in every run the row of A, in its new place, and the head show the badge, and the box is ticked

#### Scenario: web-content-items/R23-S30 A hidden item cannot be added to homework
- **GIVEN** a part with a hidden gap-fill item, a hidden theory item and a gap-fill item that is not hidden; in a second run a lesson whose only items are hidden
- **WHEN** the teacher enters select mode (web-homework R1) and presses the rows of the hidden items
- **THEN** their checkboxes are natively disabled and unticked, each row shows "Cannot be added: it is hidden from students." linked to its checkbox by `aria-describedby`, also the theory one, and no badge; their names stay "{type}, {text}"
- **AND** the count does not rise, the other item can be ticked, and in the second run the bar says "Nothing here can be added to homework."

#### Scenario: web-content-items/R23-S31 An item found hidden after it was ticked is left out
- **GIVEN** select mode with two gap-fill items ticked, "Selected: 2", in a part that shows the reload alert of R3-S12, and the first of them hidden in another tab
- **WHEN** the teacher presses that part's "Try again" and the list answers
- **THEN** the first row is disabled and unticked with the reason of R23-S30, and the count reads "Selected: 1"
- **AND** the dialog of "Add to homework" then sends the second item only

#### Scenario: web-content-items/R23-S32 A failure for a left item whose list no longer holds it removes its row
- **GIVEN** the items A, B and C, A selected with its `PUT` held, A deleted in another tab, and B chosen meanwhile
- **WHEN** the `PUT` answers 500 and the items list requested after it no longer holds A
- **THEN** exactly one items request of the part was sent, the row of A is removed with the alert "This item no longer exists. The list has been updated." above the rows, and no alert of the checkbox is shown
- **AND** B stays selected and focus stays on the row of B, as R3-S29 says

### Requirement: R24 Hiding an item in Russian, on phones and by keyboard
The checkbox, the badge and their messages SHALL be in English and Russian, fit a phone screen with no horizontal scroll, and be usable by keyboard alone.

#### Scenario: web-content-items/R24-S1 Every string is in Russian
- **GIVEN** the UI language `ru` and a theory item that is not hidden
- **WHEN** the teacher ticks the checkbox with the answer held and then answered, unticks it, meets a 409 `ITEM_IN_HOMEWORK` and a 500 whose list is unchanged, and then enters select mode with the item hidden
- **THEN** the checkbox and the badges read «Скрыт от учеников», the pending text «Сохранение…», the line under "How students see it" «Пока элемент скрыт, ученики его не видят.», and the row's name ends with «, Скрыт от учеников»
- **AND** the announcements are «Элемент скрыт от учеников.» and «Элемент больше не скрыт.», the alerts «Этот элемент входит в незавершённое домашнее задание, поэтому скрыть его нельзя. Его можно будет скрыть, когда задание будет завершено.» (U+00A0 after the first «в») and «Что-то пошло не так. Попробуйте ещё раз.», and the reason in select mode «Нельзя добавить: элемент скрыт от учеников.»

#### Scenario: web-content-items/R24-S2 A hidden item fits a phone
- **GIVEN** hidden items and one item that is not hidden, each with a 200-character title with no spaces and a long text, in `en` and in `ru`
- **WHEN** the outline, the editor view (also while the call is held and with the alert of R23-S13 on the item that is not hidden) and select mode are shown 360 and 320 CSS px wide
- **THEN** the page has no horizontal scroll, the badges and the label are shown in full inside their row or head and not clipped, the title and the texts wrap, the badges' words wrap when they do not fit, and no control overlaps another
- **AND** the row badge stands on its own line under the type and the text, no wider than that space
- **AND** the hit target of the checkbox is at least 24 by 24 CSS px

#### Scenario: web-content-items/R24-S3 The whole flow works by keyboard on a desktop
- **GIVEN** the lesson page at 80rem and wider with a theory item selected, UI language `en`
- **WHEN** the teacher tabs from "Move" of the editor head, presses Space, waits for the answer and presses Space again
- **THEN** one Tab from "Move" focuses the checkbox "Hidden from students" with the focus ring and the next Tab goes to "Title"
- **AND** the first Space sends the `PUT` and the second the `DELETE`, and focus stays on the checkbox while each call runs and after it
- **AND** after the first answer the item's row, reached by keyboard, has the accessible name ending with "Hidden from students"

#### Scenario: web-content-items/R24-S4 The whole flow works by keyboard on a phone
- **GIVEN** the editor view at 360 CSS px of a theory item, UI language `en`
- **WHEN** the teacher tabs through the head, presses Space on the checkbox, and after the answer goes back to the outline
- **THEN** the tab order in the head is "Delete", "Up", "Down", "Move", the checkbox, then "Title"
- **AND** focus stays on the checkbox through the call, and the item's row in the outline has the badge and the accessible name ending with "Hidden from students"

## MODIFIED Requirements

### Requirement: R8 Saving an item, leaving with unsaved changes and the student preview

A registered type's editor SHALL keep changes only on Save: a footer with Save, Discard and a status note; Save of a saved item sends one `PATCH`; a draft's footer is R15 and R16. A failure keeps the typed title and text unless the session ended or the lesson is gone. Leaving unsaved changes in ways the page controls SHALL ask "Discard changes?" first unless the action confirms itself or the item is gone. A "How students see it" box SHALL show the type's `View` over `project(draft)`.

#### Scenario: web-content-items/R8-S1 The footer of an editor with no unsaved changes
- **GIVEN** a selected theory item with no unsaved changes at 80rem and wider, UI language `en`, and in a second run `ru`
- **WHEN** the editor is shown
- **THEN** after the type's editor a footer holds the primary button "Save" («Сохранить»), the secondary button "Discard" («Сбросить»), natively disabled, and the muted note "Saved" («Сохранено») with the `check` icon
- **AND** the note is not a live region and has no `role`
- **AND** the tab order in the pane after the head's buttons is the checkbox "Hidden from students" («Скрыт от учеников», web-content-items/R23), the Title field, the textarea, "Save" (the disabled "Discard" is skipped), then the links and scroll regions inside the "How students see it" box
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

### Requirement: R22 The preview page shows the lesson through the registry views with local state only

The preview page SHALL show the lesson as the student page does (web-student-content R3): the `h1` is the lesson title, parts as `h2` sections, items not hidden from students with title and registry `View` over the saved item's `project(payload)`, in the course language, without `onAnswer`: local state only, no Send, result or answer request. A notice under the `h1` SHALL say nothing is saved or sent. The page SHALL show loading, error, not-found, empty and unsupported states, and fit a phone.

#### Scenario: web-content-items/R22-S1 The saved lesson is shown in order through the registry views
- **GIVEN** the lesson "Present Simple" of the course "English B1" with the part "Warm-up" holding a theory item titled "Hello" (text "Say **hello**.") and the part "Practice" holding an untitled gap-fill item (text "I have a ", gap with the accepted answer "cat", text "."), the editor of the lesson page open on the theory item with an unsaved change, and in a second run the UI language `ru` with the Cyrillic lesson "Простое настоящее" and a gap-fill item whose accepted answer is «кот»
- **WHEN** the teacher opens the preview page from the "Preview" link
- **THEN** the `h1` is "Present Simple", the sections "Warm-up" and "Practice" are `h2` headings in the order the parts request returned, and each item stays in its part in the order the items request returned
- **AND** the theory item shows an `h3` "Hello" and its Markdown rendered by its `View`, the unsaved change is not shown (the saved text is), the gap-fill item shows no heading and its text with one input "Gap 1" («Пропуск 1» in the second run), and no accepted answer appears in the page's text, in an input value or in an attribute of its DOM
- **AND** the requests sent are the course, the lesson list, the parts list and one items request per part, each once, no request to `/api/student/` and no answers request

#### Scenario: web-content-items/R22-S2 The page is the reading column with the back link, the notice and no side panel
- **GIVEN** the preview page loaded at 1280 and at 1920 CSS px, UI language `en`, with a gap-fill item and a theory item
- **WHEN** it is shown
- **THEN** the page area beside the rail is white (`--color-surface`), the text column is `--reading-width` (40rem) wide and centred in it at `--text-reading` on `--line-height-reading`, and no lesson tree, side panel or progress bar is shown
- **AND** the order in the column is the back link, the `h1`, the notice, the parts; the part headings are `--text-large` at weight 600 and the item titles `--text-reading` at weight 600, as web-student-content/R3-S11 says
- **AND** the page has one `main`, one `h1`, `h2` for parts and `h3` for titled items, and the rail item "Courses" has `aria-current="page"`

#### Scenario: web-content-items/R22-S3 One neutral notice says what the preview is
- **GIVEN** the preview page, UI language `en`, and in a second run `ru`
- **WHEN** it is shown loading, loaded, with no part, and with the load error of R22-S8
- **THEN** one notice with the `info` icon and `role="status"` stands under the `h1` and reads "Preview: this is how students see the lesson. What you enter here is not saved or sent." («Предпросмотр: так урок видят ученики. Всё, что вы вводите здесь, не сохраняется и не отправляется.» in Russian), in the neutral banner look with no shadow
- **AND** the notice holds exactly that text and no other sentence, and the not-found state of R22-S9 shows no notice

#### Scenario: web-content-items/R22-S4 A typed answer stays local and nothing is sent
- **GIVEN** the preview page with a gap-fill item of two gaps, a log of every request the page makes (`fetch`, XHR and `sendBeacon`, from the first paint to the end of the run, the `/api/student/` and answers paths included), and the lesson also holding a theory item
- **WHEN** the teacher types "cat" into "Gap 1", presses Enter in the field, and types a second value into "Gap 2"
- **THEN** both inputs hold what was typed, and `main` holds no `form`, no button "Send" or "Sending…", no result line or mark, no right-answer text and no live region other than the notice, whose text is unchanged
- **AND** the request log holds no entry after the page has loaded
- **AND** after a reload the inputs are empty again

#### Scenario: web-content-items/R22-S5 Empty lesson, empty part and an untitled item
- **GIVEN** a lesson with no part, in a second run a lesson with a part holding no item, and in a third run a part holding an item whose title is empty
- **WHEN** the preview page is shown
- **THEN** the lesson with no part shows under the notice the muted `--text-base` line "This lesson has no content yet." (Russian «В этом уроке пока нет материалов.») and no list or button
- **AND** the empty part shows its `h2` and under it the muted line "Nothing in this part yet." (Russian «В этой части пока ничего нет.»), and the untitled item shows no heading element

#### Scenario: web-content-items/R22-S6 An item of an unregistered type is a muted line
- **GIVEN** a lesson holding an item of a type with no registry entry, titled "Odd", followed by a theory item, and in a second run the registered type `theory`
- **WHEN** the preview page is shown
- **THEN** the unregistered item shows its `h3` "Odd" and under it the muted `--text-base` line "This item cannot be shown yet." (Russian «Этот элемент пока нельзя показать.») in the UI language, with no control
- **AND** the theory item after it is shown as usual

#### Scenario: web-content-items/R22-S7 A `project` or a `View` that throws does not take the page down
- **GIVEN** a registry with an entry whose `project` throws, one whose `View` throws, and the working theory entry, a lesson holding one item of each, and a gap-fill item whose payload is `null`
- **WHEN** the preview page is shown
- **THEN** each item that throws shows its title and the line "This item cannot be shown yet." and the other items are shown as usual, with the `h1`, the notice and the back link still there
- **AND** `project` runs inside the item's boundary, so the throw of one item does not reach another, and nothing of the item's content is written to the console or a log (constitution section 5)

#### Scenario: web-content-items/R22-S8 Loading and a failed load with "Try again"
- **GIVEN** the course, lesson list and parts requests held, in a second run the parts request failing with a server error, in a third run the lesson list answering 200 with a body that is not a list, and in a fourth run only the course request failing with a server error while the lesson list and the parts answer
- **WHEN** the teacher opens the preview page
- **THEN** while held the `h1` (the router-state title, else "Lesson") and the notice are shown with the plain loading text "Loading…" under them, and no part, no item, no empty text and no error text
- **AND** in the second and third runs an alert "The parts could not be loaded." and a separate secondary "Try again" button are shown under the notice, with no part
- **AND** while the retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry shows the lesson and a failed retry keeps the alert; when the teacher has not moved focus meanwhile, a success moves it to the `h1` and a failure keeps it on "Try again"
- **AND** in the fourth run the page shows the lesson as in R22-S1 with no alert (a course failure other than 404 is tolerated, as on the lesson page), the phone parent line reads "Course" («Курс»), the `View` of each item receives no content language (an empty `lang`), the item's text and inputs carry no `lang` attribute, not even an empty one, so they inherit the document's UI language, and the code names no language (constitution section 9)

#### Scenario: web-content-items/R22-S9 A missing lesson shows the teacher's not-found state
- **GIVEN** a lesson list that does not hold the lesson `l1`, in a second run the parts request answering 404, in a third run the course request answering 404, in a fourth run a retry that answers 404, and in a fifth run, on the real backend with two teachers, teacher B opening the address of teacher A's course and lesson, and in a sixth run B opening A's lesson id under B's own course id
- **WHEN** the teacher opens the preview page
- **THEN** in every run the `h1` reads "Lesson" (Russian «Урок»), also when the title came in the router state, and in the fifth and sixth runs no title, part or item of A's lesson appears anywhere in the page, a danger status message "This lesson could not be found. Go back to the course and pick another lesson." with `role="alert"` and a link "Go to the course" to `/teacher/courses/c1` are shown, with no notice, no part and no item
- **AND** the back link above the `h1` stays at 1024 CSS px and wider, and in the fourth run, when the teacher has not moved focus meanwhile, focus is on the `h1`

#### Scenario: web-content-items/R22-S10 One part's items fail or load slowly while the others show
- **GIVEN** a lesson with three parts, the items request of the second held, in a second run answering 500, in a third run the items request of the third answering 404 while the parts list read again no longer holds that part, in a fourth run the same 404 while the parts list read again answers 404, in a fifth run the "Try again" of the second part ending with that part gone from the parts list read again, and in a sixth run the "Try again" of the second part answering 404 while the parts list read again still holds it
- **WHEN** the teacher opens the preview page
- **THEN** the first part shows its items, the second shows its `h2` and "Loading…" under it until its request answers, and the page shows no whole-page error
- **AND** in the second run the second part shows an alert "The items could not be loaded." with its own "Try again", the other parts stay as they are, while its retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it, and a successful "Try again" shows the items of that part and, when the teacher has not moved focus meanwhile, moves focus to that part's `h2` (`tabindex="-1"`), never to `<body>`
- **AND** in the third run an items request answered 404 makes the page read the parts list again (as the lesson page does, R1-S38): the part is dropped, the other parts stay as they are and the page shows no error
- **AND** in the fourth run the parts list read again answers 404, so the lesson is gone and the page shows the not-found state of R22-S9
- **AND** in the fifth run the pressed "Try again" and its part are gone, so, when the teacher has not moved focus meanwhile, focus goes to the page `h1` (a named target, never `<body>`)
- **AND** in the sixth run the part stays failed with its alert and its "Try again", which keeps focus when the teacher has not moved it meanwhile; no focus move happens

#### Scenario: web-content-items/R22-S11 The content language is the course's target language, else its instruction language
- **GIVEN** the course request returns `instructionLanguage` `ru` and `targetLanguage` `en`, in a second run `targetLanguage` `null`, and the UI language is `en`
- **WHEN** the preview page is shown with a gap-fill item and a theory item
- **THEN** in the first run the `View` of each item receives the `lang` `en` and the item's text and inputs carry `lang="en"`, while the notice, the headings and the controls carry the UI language, and in the second run the `lang` is `ru`
- **AND** the code names no language: the two codes come from the course response (constitution section 9)
- **AND** when the course request failed with a server error there is no course language: the `View` receives no content language (an empty `lang`) and the item's text and inputs carry no `lang` attribute, not even an empty one (R22-S8)

#### Scenario: web-content-items/R22-S12 The preview fits a phone screen in both languages
- **GIVEN** a lesson with a 200-character title without spaces, a part title of 100 characters, a gap-fill item of 25 gaps and a text segment of 500 letters with no space, a theory item with a formula, a wide table and a long word, in `en` and in `ru`
- **WHEN** the preview page is shown 360 and 320 CSS px wide with the tab bar below
- **THEN** the titles, the notice and the long word wrap and are not clipped, the inputs wrap with the text, and the page has no horizontal scroll
- **AND** the title bar shows the back button and the parent line, and a focused gap input is not hidden by the tab bar (WCAG 2.4.11)

#### Scenario: web-content-items/R22-S13 A retry on the preview leaves focus where the teacher moved it
- **GIVEN** the preview page whose load failed (first two runs) or whose one part's items failed (last two), with the retried requests held: the page load answering with the lesson in one run and 404 in a second; one part's items answering 200 in a third, and in a fourth 404 while the parts list read again no longer holds that part
- **WHEN** the teacher presses "Try again" (of the page in the first two runs, of the part in the others), moves focus to the back link above the `h1` while the request runs, and the answer then arrives
- **THEN** focus stays on the back link
- **AND** the first run shows the lesson, the second the not-found state of R22-S9, the third that part's items, and the fourth the other parts without that part

#### Scenario: web-content-items/R22-S14 Items hidden from students are left out of the preview
- **GIVEN** the lesson with the part "Warm-up" holding a theory item titled "Hello" and a hidden theory item titled "Teacher note" (text "Do not read aloud."), followed by the part "Notes" whose only item is hidden, titled "Answers" (text "Key: cat."), and then the part "Practice" with an item that is not hidden
- **WHEN** the teacher opens the preview page, and in a second run presses "Try again" of a part whose items failed and whose retry answers with one item hidden and one not
- **THEN** neither the hidden titles nor their texts are anywhere in the page's DOM, in text or in an attribute, and in the second run the retried part shows only the item that is not hidden
- **AND** the part "Notes" keeps its `h2` and shows "Nothing in this part yet.", the other parts and items keep their order, and the requests are those of R22-S1
- **AND** the lesson page of the same lesson still lists the hidden items, with their badge (R23)
