# Spec Delta

## ADDED Requirements

### Requirement: R25 The teacher sets the number of attempts and a hint of an item
The editor of a saved item of a registered type SHALL have the field "Hint for students (optional)", for a type checked automatically also the select "Number of attempts", and one own button that saves the changed fields with `PUT` or `DELETE` on `.../items/{itemId}/attempts` and `/hint`; a failure keeps the typed value and shows at its field. In every saved item's editor these controls SHALL stand between the footer and the preview, whatever Tab list another capability gives.

#### Scenario: web-content-items/R25-S1 A type checked automatically has both fields
- **GIVEN** at 80rem and wider, UI language `en`, a saved item of each of the types gap-fill, dropdown, gap-fill-word-box, test, true-false, numeric, matching, reorder, sort and label-pictures, one per run
- **WHEN** the item is opened
- **THEN** in every run a separate form after the item form's footer and before "How students see it" holds the heading "Hint and attempts", the select "Number of attempts" with the options "No limit", "1" to "10" in this order and the help text "After the last attempt students see the correct answer. Students who have already used that many attempts cannot send another answer.", the textarea "Hint for students (optional)" (in the course's `lang`) with the help text "Up to 500 characters. Leave empty to remove the hint.", and the secondary button "Save hint and attempts"
- **AND** no request is sent and no note stands beside the button

#### Scenario: web-content-items/R25-S2 A type not checked automatically has only the hint
- **GIVEN** a saved item of each registered type that is not checked automatically, one per run: theory, image, audio, video, link, embed, free-text, voice-recording, photo-answer and every other such type (`wordlist` too, where it is registered)
- **WHEN** the item is opened
- **THEN** in every run the form holds the heading "Hint", the textarea "Hint for students (optional)" and the button "Save hint", and no select "Number of attempts"

#### Scenario: web-content-items/R25-S3 A type with no registry entry has neither field
- **GIVEN** an item of a type with no registry entry, holding a hint and a limit in the items answer
- **WHEN** the item is selected
- **THEN** the pane shows the head alone, with no hint field, no select and no button for them

#### Scenario: web-content-items/R25-S4 A draft has no fields until its first Save
- **GIVEN** an open draft of a type checked automatically, filled so that it can be saved, with its create held
- **WHEN** the draft is shown, the teacher presses "Save" and the create answers 201
- **THEN** while the item is a draft, also while its Save is held, there is no hint field, no select and no button for them
- **AND** after the answer the form is shown with "No limit" and an empty hint, and no note

#### Scenario: web-content-items/R25-S5 The fields show the stored values
- **GIVEN** gap-fill items whose list answer holds `maxAttempts` null and `hint` null, `maxAttempts` 1 and the hint "Look at the verb", and `maxAttempts` 10 and the hint «Вспомни падеж», one per run
- **WHEN** each is opened and its button pressed with nothing changed
- **THEN** the select shows "No limit", "1" and "10" and the textarea "", "Look at the verb" and «Вспомни падеж»
- **AND** no request is sent and no note appears

#### Scenario: web-content-items/R25-S6 A stored hint with CRLF or over 500 units is shown whole and is not unsaved
- **GIVEN** an item whose stored hint is "one\r\ntwo", and in a second run one whose stored hint is 501 `a`
- **WHEN** the item is opened, another row is pressed, the item is opened again, "3" is chosen and the button is pressed
- **THEN** the textarea holds both lines, or all 501 letters, the note is absent after opening and no "Discard changes?" dialog opens at the row press
- **AND** the press sends only the `PUT` of the limit, never the hint, and no error is shown at the hint

#### Scenario: web-content-items/R25-S7 A limit outside 1 to 10 or malformed is not changed by saving the hint
- **GIVEN** an item whose list answer holds `maxAttempts` 12, in a second run `maxAttempts` "3" (a string), in a third run 2.5
- **WHEN** the item is opened, a hint is typed and the button pressed
- **THEN** in the first run the select shows an extra option "12", selected, beside "No limit" and "1" to "10"; in the other runs it shows "No limit"
- **AND** in every run only the `PUT` of the hint is sent: no request names the limit
- **AND** in the first run choosing "3" and then "12" again leaves the limit unchanged, so it is not sent

#### Scenario: web-content-items/R25-S8 The controls stand between the footer and the preview for an item of another capability
- **GIVEN** at 80rem and wider a saved dropdown item with no unsaved changes
- **WHEN** the teacher moves focus to "Save" of the item and presses Tab
- **THEN** focus goes in turn to the select "Number of attempts", the textarea "Hint for students (optional)" and the button "Save hint and attempts" (the disabled "Discard" is skipped), and only then into the "How students see it" box

#### Scenario: web-content-items/R25-S9 Saving only the hint
- **GIVEN** a gap-fill item with no limit and no hint, UI language `en`, focus on "Save hint and attempts" after typing "Look at the verb"
- **WHEN** the teacher presses the button and the `PUT` answers 200 with the item holding the hint
- **THEN** exactly one request was sent: `PUT .../items/{itemId}/hint` with `{"text": "Look at the verb"}`
- **AND** the note beside the button reads "Saved" with the `check` icon, the page's hidden status says "Changes saved." once, and the button is enabled with focus on it
- **AND** the item's row, head and unchanged item form show the item of the answer, a title changed in another tab included, and pressing the button again sends nothing

#### Scenario: web-content-items/R25-S10 Saving only the limit
- **GIVEN** a gap-fill item with no limit and the hint "Look at the verb"
- **WHEN** the teacher chooses "3", presses the button and the `PUT` answers 200
- **THEN** exactly one request was sent: `PUT .../items/{itemId}/attempts` with `{"maxAttempts": 3}`, the note reads "Saved" and "Changes saved." is announced

#### Scenario: web-content-items/R25-S11 Saving both sends the limit first and then the hint
- **GIVEN** a gap-fill item with no limit and no hint, "3" chosen and "Look" typed, the `PUT` of the limit held
- **WHEN** the teacher presses the button and both calls then answer 200
- **THEN** while the first call is held only `PUT .../attempts` with `{"maxAttempts": 3}` has been sent; after its answer `PUT .../hint` with `{"text": "Look"}` is sent
- **AND** after the second answer the select shows "3", the textarea "Look", the note reads "Saved" and "Changes saved." is announced once, not once per call

#### Scenario: web-content-items/R25-S12 Nothing changed sends nothing
- **GIVEN** a gap-fill item with the limit 3 and the hint "Look", and no note beside the button
- **WHEN** the teacher presses the button; then types "!" and deletes it, chooses "5" and then "3", and presses the button again
- **THEN** no request is sent either time and nothing is announced
- **AND** after the values are back the note is absent again

#### Scenario: web-content-items/R25-S13 Clearing the hint and a blank hint
- **GIVEN** a theory item with the stored hint "Look"; in a second run the same; in a third run a theory item with no hint
- **WHEN** the teacher empties the textarea (first run), or replaces its text by spaces, a line break and U+00A0 (second run), or types those into the empty textarea (third run), and presses "Save hint"
- **THEN** in the first two runs one `DELETE .../hint` with no body is sent and after its 200 the textarea is empty and the note reads "Saved"
- **AND** in the third run, typed key by key, the textarea keeps what was typed, nothing is sent, no note appears and leaving the item asks nothing
- **AND** in a fourth run like the third, a letter is then typed before the press: the textarea holds the blanks followed by the letter, and `PUT .../hint` sends exactly that text

#### Scenario: web-content-items/R25-S14 "No limit" removes the limit
- **GIVEN** a gap-fill item with the limit 3
- **WHEN** the teacher chooses "No limit" and presses the button
- **THEN** exactly one request is sent: `DELETE .../attempts` with no body, and after its 200 the select shows "No limit" and the note reads "Saved"

#### Scenario: web-content-items/R25-S15 The hint is sent exactly as typed
- **GIVEN** an item with no hint; in one run a text with two spaces at each end, two line breaks and an emoji; in a second run the single character U+200B; in a third run «Ёж: смотри на окончание»
- **WHEN** the teacher presses the button
- **THEN** in every run `PUT .../hint` is sent with `text` equal to the typed text, nothing trimmed, replaced or escaped by the page

#### Scenario: web-content-items/R25-S16 The hint holds at most 500 UTF-16 units
- **GIVEN** a gap-fill item with no hint and no limit, UI language `en`; in one run a hint of 250 emoji (500 units), in a second run the same followed by "a" (501 units) with "3" chosen
- **WHEN** the teacher presses the button
- **THEN** in the first run the hint is sent whole
- **AND** in the second run no request is sent at all, the limit's included, "The hint is longer than 500 characters. Shorten it." is shown under the textarea, which is marked invalid and takes focus, and both typed values stay, unsaved
- **AND** the textarea has no `maxlength`, so a pasted text is never cut

#### Scenario: web-content-items/R25-S17 A hint the backend refuses for its characters
- **GIVEN** a hint holding U+0000, and in a second run a lone surrogate U+D800
- **WHEN** the teacher presses the button and the `PUT` answers 400 `VALIDATION_FAILED` with `[{"field": "text", "code": "INVALID_FORMAT"}]`
- **THEN** the text was sent as typed, "This value is not valid. Check it." is shown under the textarea, which takes focus, and the typed text stays, unsaved

#### Scenario: web-content-items/R25-S18 The note beside the button
- **GIVEN** an opened gap-fill item with nothing changed
- **WHEN** the teacher types a hint, saves it with a 200, then types one more letter, deletes it, and opens another item and comes back
- **THEN** the note is absent at first, reads "Unsaved changes" after typing, "Saved" after the save, "Unsaved changes" after the letter, is absent after the letter is deleted, and is absent after coming back
- **AND** the note is not a live region, and the item form's own note does not change

#### Scenario: web-content-items/R25-S19 The button while the save runs
- **GIVEN** a changed hint and limit with the first `PUT` held
- **WHEN** the teacher presses the button, presses it again and submits the form once more by script
- **THEN** the button reads "Saving…" with `aria-busy="true"`, is natively disabled and keeps its width, the note keeps "Unsaved changes", the select and the textarea stay enabled and editable, and nothing is announced
- **AND** exactly one request has been sent

#### Scenario: web-content-items/R25-S20 A value changed while the save runs stays unsaved
- **GIVEN** "3" chosen and "Look" typed, the button pressed and the `PUT` of the limit held
- **WHEN** the teacher chooses "5" and types "!" at the end of the hint, and both calls answer 200
- **THEN** the calls carried 3 and "Look", the values at the press, although the hint's call started after the change
- **AND** the select shows "5" and the textarea "Look!", the note reads "Unsaved changes", nothing is announced as saved, and the next press sends 5 and "Look!"

#### Scenario: web-content-items/R25-S21 The limit is refused and the hint is saved
- **GIVEN** "3" chosen and "Look" typed on an item with neither, focus on the button
- **WHEN** the teacher presses it, the `PUT` of the limit answers 400 `VALIDATION_FAILED` with `[{"field": "maxAttempts", "code": "INVALID_FORMAT"}]` and the `PUT` of the hint 200
- **THEN** both calls were sent; "This value is not valid. Check it." is shown under the select, which takes focus and keeps "3"; the hint is saved
- **AND** the note reads "Unsaved changes", "Changes saved." is not announced, the hidden status says the error's text, and the next press sends only the limit

#### Scenario: web-content-items/R25-S22 The limit is saved and the hint is refused
- **GIVEN** the same values
- **WHEN** the `PUT` of the limit answers 200 and the `PUT` of the hint 400 with `[{"field": "text", "code": "TOO_LONG"}]`
- **THEN** the select shows the saved "3"; "The hint is longer than 500 characters. Shorten it." is shown under the textarea, which takes focus and keeps "Look"
- **AND** the note reads "Unsaved changes", nothing is announced as saved, and the next press sends only the hint

#### Scenario: web-content-items/R25-S23 Both calls fail
- **GIVEN** the same values
- **WHEN** both calls answer 429 `RATE_LIMITED`
- **THEN** "Something went wrong. Please try again." is shown under both fields, focus is on the select, both values stay, the note reads "Unsaved changes" and no list request is sent
- **AND** the next press removes both errors as it starts and sends both calls again

#### Scenario: web-content-items/R25-S24 A limit refused because the frontend's flag is wrong
- **GIVEN** a type the registry marks as checked automatically and the backend does not, and "3" chosen
- **WHEN** the `PUT` answers 400 `VALIDATION_FAILED` with `[{"field": "maxAttempts", "code": "INVALID_FORMAT"}]`
- **THEN** "This value is not valid. Check it." is shown under the select, "3" stays and no banner is shown

#### Scenario: web-content-items/R25-S25 The session ends during the save
- **GIVEN** a changed limit and hint
- **WHEN** the `PUT` of the limit answers 401
- **THEN** the session-ended flow of web-auth R6 runs, the hint is not sent and no field error is shown

#### Scenario: web-content-items/R25-S26 A forbidden or rate-limited save
- **GIVEN** a changed limit and hint
- **WHEN** the `PUT` of the limit answers 403, in a second run 403 `CSRF_INVALID`, and the page is still shown, and the `PUT` of the hint answers 200
- **THEN** the hint is still sent, "Something went wrong. Please try again." is shown under the select, the chosen limit stays unsaved and no list request is sent

#### Scenario: web-content-items/R25-S27 A lost or unreadable answer and the list holds the sent value
- **GIVEN** a changed limit, and in a second run a changed hint, in a third run a hint being removed
- **WHEN** the call fails with a network error, in further runs with 500, or with a 200 whose body is cut JSON or is no item, and the part's list, requested once after the last call, holds the sent value (null for the removal)
- **THEN** the field counts as saved: no error, the note reads "Saved" and "Changes saved." is announced
- **AND** the list request is made under the item guard, the button reading "Saving…" until it answers

#### Scenario: web-content-items/R25-S28 A lost answer and the list holds another value
- **GIVEN** an item with the limit 3, "5" chosen
- **WHEN** the `PUT` answers 500 and the list then holds `maxAttempts` 3, in a second run 7
- **THEN** the select keeps "5", "Something went wrong. Please try again." is shown under it, and the note reads "Unsaved changes"
- **AND** choosing the listed value (3, or 7 in the second run) makes the note absent and leaving asks nothing; choosing any other value sends it on the next press

#### Scenario: web-content-items/R25-S29 A lost answer and a list that fails leaves the outcome unknown
- **GIVEN** an item with the limit 3 and no hint, "5" chosen
- **WHEN** the `PUT` fails with a network error and the list request fails too
- **THEN** the generic error is shown under the select, the part shows "The items could not be loaded." with "Try again", and the note reads "Unsaved changes"
- **AND** choosing "3" again keeps the note and the leave question, and a press sends `{"maxAttempts": 3}`
- **AND** in a further run "Try again" answers with the item holding 3 while "3" is chosen: the field is then saved, the note is absent and a press sends nothing

#### Scenario: web-content-items/R25-S30 The list read after a lost answer no longer holds the item
- **GIVEN** a changed hint
- **WHEN** the `PUT` answers 500 and the list of the part no longer holds the item
- **THEN** the alert "This item no longer exists. The list has been updated." stands above the rows, and the editor shows the state of web-content-items/R8-S19 with the typed hint kept and focus on "Close item"

#### Scenario: web-content-items/R25-S31 A request that never answers
- **GIVEN** a changed hint with the `PUT` held for good
- **WHEN** the teacher presses the button and then another row
- **THEN** the button stays "Saving…" with no time limit of its own, the textarea stays editable, and the row press opens "Discard changes?"

#### Scenario: web-content-items/R25-S32 Focus after the answer
- **GIVEN** a changed limit and hint with the calls held, in one run pressed by keyboard, in a second run with the teacher then moving focus into the Title field
- **WHEN** the calls answer 200, and in further runs one of them fails
- **THEN** after success focus is on the button in the first run and stays in the Title field in the second
- **AND** after a failure focus goes to the first field with an error when it was still on the button or lost, and stays in the Title field otherwise

#### Scenario: web-content-items/R25-S33 A limit below the attempts already used is accepted with no warning
- **GIVEN** an item with no limit for which a student has used 4 attempts
- **WHEN** the teacher chooses "2", presses the button and the `PUT` answers 200
- **THEN** the note reads "Saved" and no warning or dialog is shown; the only word about used attempts is the select's help text

#### Scenario: web-content-items/R25-S34 A 404 or 401 around the list read
- **GIVEN** a changed limit and hint, the `PUT` of the limit answering 500
- **WHEN** in one run the `PUT` of the hint answers 200 and the part's list 404 `NOT_FOUND`, the part being deleted; in a second run the `PUT` of the hint answers 404 `NOT_FOUND`; in a third run 401
- **THEN** in the first run the parts are read again and the editor stays in the gone state of web-content-items/R33-S14 with the typed limit kept
- **AND** in the second run no list is requested, and the editor shows the state of web-content-items/R8-S19 with the typed values kept and no field error
- **AND** in the third run no list is requested and the session-ended flow of web-auth R6 runs

### Requirement: R33 Unsaved attempts and hint are not lost
Unsaved attempts or hint SHALL count as unsaved changes of the item: each way out that asks about the item form SHALL ask about them too, an item found gone SHALL keep them, and "Discard" and "Load saved version" SHALL leave them alone. Their save and the other item requests SHALL exclude each other. An answer for an item left meanwhile SHALL update only its row, and no answer SHALL overwrite a typed value.

#### Scenario: web-content-items/R33-S1 Each way out asks, and the answer covers both forms
- **GIVEN** an item B open with only a typed hint unsaved, and in a second run with its title changed too
- **WHEN** the teacher, one per run, presses another row, the phone title bar's back button (360 CSS px), the "Preview" link, the "Open lesson" link of the status of an earlier move, "Select", a rail link, "Profile" or "Log out" of the profile menu, or a tree link of another lesson; activates "Keep editing", does the same again and activates "Discard changes"
- **THEN** each press first opens one "Discard changes?" dialog (web-content-items/R8-S10), and "Keep editing" closes it with the typed hint, limit and title kept
- **AND** "Discard changes" does what the press does in web-content-items/R8-S22 to R8-S37, and B opened again shows its stored limit, hint and title with no note

#### Scenario: web-content-items/R33-S2 "Move", "Add item" and a draft pick drop the typed settings on confirm
- **GIVEN** B open with a typed hint and a chosen limit unsaved; in the first two runs its hint was saved once before and a press has just been refused for both, so each field shows its error
- **WHEN** the teacher presses "Move" of the head, in a second run "Add item" of a part, in a third run picks a type with no starting payload in a picker that was open before the values were typed; and confirms "Discard changes"
- **THEN** in every run the dialog opens first, and after the confirm the Move dialog, the picker or the new draft opens as web-content-items says
- **AND** in the first two runs B stays open and shows its stored limit and hint with no error and no note, also after the Move dialog is closed or B is moved to another part of the lesson

#### Scenario: web-content-items/R33-S3 A create that answers while the teacher types leaves the item open
- **GIVEN** a create of another item held, and then a hint typed in the open item B
- **WHEN** the create answers 201
- **THEN** B stays open with the typed hint, and the new item is in its part

#### Scenario: web-content-items/R33-S4 Closing or reloading the tab
- **GIVEN** B with only a chosen limit unsaved, and in a second run B with nothing unsaved after a settings save
- **WHEN** the browser tab is closed or reloaded
- **THEN** in the first run the page cancels the `beforeunload` event and shows no dialog of its own; in the second nothing is asked

#### Scenario: web-content-items/R33-S5 Delete asks nothing about the settings
- **GIVEN** B with a typed hint unsaved
- **WHEN** the teacher presses "Delete" and confirms "Delete item", and in a second run deletes B's part through its dialog
- **THEN** only the delete dialog opens, and the typed hint goes with the item or part with no further question

#### Scenario: web-content-items/R33-S6 "Discard" and "Load saved version" leave the settings alone
- **GIVEN** B with a changed title and a typed hint; in a second run the conflict of web-content-items/R8-S15 with a typed hint
- **WHEN** the teacher presses "Discard" and confirms, and in the second run "Load saved version" and confirms
- **THEN** the title and text return to the saved ones and the typed hint stays with "Unsaved changes" beside its button
- **AND** with only the hint typed, the item's "Discard" is disabled

#### Scenario: web-content-items/R33-S7 The item's Save keeps the typed settings
- **GIVEN** B at the version 3 with a changed title, a chosen limit and a typed hint
- **WHEN** the teacher presses the item's "Save" and the `PATCH` answers 200 with the version 4
- **THEN** the `PATCH` carried only the version, title and payload, the chosen limit and typed hint stay unsaved, and a press of the settings button sends both
- **AND** the next item Save sends `"version": 4`

#### Scenario: web-content-items/R33-S8 A settings save keeps the unsaved item form and its version
- **GIVEN** B at the version 3 with a changed title and a typed hint; in a second run B saved in another tab meanwhile, so the answer of the settings save holds the version 4 and the title "Welcome"
- **WHEN** the teacher presses the settings button and it answers 200
- **THEN** the Title field keeps the typed title and the item's note "Unsaved changes", while the row and head show the item of the answer
- **AND** the next item Save sends `"version": 3`, so in the second run it answers 409 and the conflict of web-content-items/R8-S15 follows

#### Scenario: web-content-items/R33-S9 While the settings are being saved other item requests are ignored
- **GIVEN** B with unsaved title and hint and the `PUT` of the hint held
- **WHEN** the teacher presses the item's "Save", the checkbox "Hidden from students", "Up", "Down", "Delete", "Move", "Add item", "Select" and "Rename" of a part head
- **THEN** no further request is sent, no dialog or picker opens, the checkbox keeps its state, the buttons are not disabled by this, and the typed values stay unsaved
- **AND** after the answer the same presses act again

#### Scenario: web-content-items/R33-S10 The settings button is ignored while another request holds the page
- **GIVEN** B with a typed hint, and in one run the item's Save held, in a second run the checkbox call held, in a third run a move held
- **WHEN** the teacher presses the settings button
- **THEN** no `hint` or `attempts` request is sent, nothing on the form changes, and the typed hint stays unsaved
- **AND** after the held request answers, a press sends the hint

#### Scenario: web-content-items/R33-S11 A version conflict open while the settings are saved
- **GIVEN** the conflict of web-content-items/R8-S15, its list request answered, and a typed hint
- **WHEN** the teacher saves the hint with a 200 and then presses "Save again"
- **THEN** the conflict banner and the typed title and text stay through the settings save, the hint is saved, and "Save again" sends the version the banner holds

#### Scenario: web-content-items/R33-S12 The settings save finds the open item deleted
- **GIVEN** B with a chosen limit and a typed hint, B deleted in another tab
- **WHEN** the teacher presses the settings button and the `PUT` of the limit answers 404 `NOT_FOUND`
- **THEN** the hint is not sent, and the editor shows the state of web-content-items/R8-S19: its banner, focus on "Close item", the row kept
- **AND** the select and textarea keep the typed values, with no settings button and no settings note, leaving asks "Discard changes?", and "Close item" asks nothing

#### Scenario: web-content-items/R33-S13 The settings save of an item left finds it deleted
- **GIVEN** the save of B's hint held, B deleted in another tab, and the teacher having discarded to the row C
- **WHEN** the `PUT` answers 404
- **THEN** B's row leaves as web-content-items/R8-S35 and R8-S38 say, with no banner and no announcement, and C stays open unchanged

#### Scenario: web-content-items/R33-S14 An item found gone elsewhere keeps settings that are unsaved alone
- **GIVEN** B with only a typed hint unsaved and B deleted in another tab, and in a fourth run B's part deleted
- **WHEN** the page learns it from a list reload, in a second run from the 404 of the checkbox, in a third run from the 404 of "Up", in a fourth run from the part being found gone
- **THEN** in every run the editor stays in the state of web-content-items/R8-S19 with the typed hint kept and focus on "Close item"

#### Scenario: web-content-items/R33-S15 A late answer only updates the row and the second call is not sent
- **GIVEN** B with a changed limit and hint, the `PUT` of the limit held, and the teacher having confirmed "Discard changes" to open C
- **WHEN** the `PUT` answers 200, in a second run 500, in a third run after the teacher left the lesson page
- **THEN** in every run the hint is not sent, C's fields show C's stored values, and no error, note, announcement or focus move follows
- **AND** in the first run B's row is updated and B opened again shows the new limit and the stored hint; in the second the part's list is still read; in the third the answer changes nothing

#### Scenario: web-content-items/R33-S16 Coming back to the same item before the answer
- **GIVEN** the save of B's limit held, the teacher having discarded to C and then opened B again
- **WHEN** the `PUT` answers 200
- **THEN** B's fields, showing the stored values until then with the button reading "Saving…", show the saved limit, no "Saved" note appears, nothing is announced, and the hint of the old press is not sent
- **AND** a value typed in B before the answer is not overwritten

#### Scenario: web-content-items/R33-S17 A new list updates clean fields and leaves typed ones
- **GIVEN** B open, its limit and hint changed in another tab, and in a second run with a hint typed here first
- **WHEN** the part's list is read again (after "Down", or "Try again")
- **THEN** in the first run the fields show the listed values with no note; in the second the textarea keeps the typed hint as unsaved, and the untouched select shows the listed limit

#### Scenario: web-content-items/R33-S18 The layout switch and the UI language keep the typed values
- **GIVEN** a chosen limit and a typed hint unsaved, focus in the textarea with three letters selected, at 1100 CSS px
- **WHEN** the window is narrowed to 1000 CSS px and widened again, and the UI language is changed to `ru`
- **THEN** after each step the values are kept and still unsaved, and nothing is sent
- **AND** across the width switch focus and the selection stay in the textarea

#### Scenario: web-content-items/R33-S19 "Up" and "Down" keep the typed values
- **GIVEN** a chosen limit and a typed hint unsaved
- **WHEN** the teacher presses "Down" and then "Up", each answering 200
- **THEN** no dialog opens and both values stay, unsaved

### Requirement: R32 The preview box shows the attempt line and the hint button
Under the type's view the "How students see it" box of a saved item SHALL show "Attempt 1 of N" when the type is checked automatically and a limit is chosen, and the button "Show hint" when the typed hint is not blank; pressing it SHALL show the hint in its place. Both SHALL follow the typed values, saved or not, and the box SHALL send nothing.

#### Scenario: web-content-items/R32-S1 The attempt line follows the chosen limit
- **GIVEN** a saved gap-fill item with no limit, UI language `en`
- **WHEN** the teacher chooses "3", then "5", then "No limit", without saving
- **THEN** the box shows under the view "Attempt 1 of 3", then "Attempt 1 of 5", then no attempt line, and no request is sent
- **AND** an item with a stored limit 2 shows "Attempt 1 of 2" when opened

#### Scenario: web-content-items/R32-S2 A type not checked automatically has no attempt line
- **GIVEN** a theory item whose list answer holds `maxAttempts` 3 and the hint "Look"
- **WHEN** it is opened
- **THEN** the box holds "Show hint" and no attempt line

#### Scenario: web-content-items/R32-S3 A blank hint gives no button
- **GIVEN** an item with no hint
- **WHEN** the teacher types spaces, line breaks and U+00A0, and then a letter
- **THEN** the box has no "Show hint" until the letter is typed, and has it then, with no request

#### Scenario: web-content-items/R32-S4 Pressing "Show hint" shows the text and moves focus to it
- **GIVEN** an item with the typed, unsaved hint "Look at the verb"
- **WHEN** the teacher presses "Show hint" in the box
- **THEN** the button is gone, "Look at the verb" stands in its place as plain text, focus is on that text, and no request is sent

#### Scenario: web-content-items/R32-S5 The shown hint follows the field
- **GIVEN** the hint shown by R32-S4
- **WHEN** the teacher adds "!" to the hint, then empties the field, then types "New"
- **THEN** the box shows "Look at the verb!", then neither text nor button, then the button "Show hint" with the text not shown

#### Scenario: web-content-items/R32-S6 Another item starts with the button
- **GIVEN** the hint of B shown
- **WHEN** the teacher opens C, which has a hint, and then B again
- **THEN** both show "Show hint" and no hint text

#### Scenario: web-content-items/R32-S7 The line and button are UI text and the hint is content
- **GIVEN** a course in `en` and the UI in `ru`, and in a second run a course in `ru` and the UI in `en`, with a limit 3 and a hint
- **WHEN** the box is shown and "Show hint" pressed
- **THEN** «Попытка 1 из 3» and «Показать подсказку» (in the second run "Attempt 1 of 3" and "Show hint") carry the UI language's `lang`, and the hint text is in the course's `lang`

#### Scenario: web-content-items/R32-S8 Line breaks are kept and long words wrap
- **GIVEN** at 360 CSS px a hint of two lines, the second a 300-letter word, holding `**x**`
- **WHEN** the teacher presses "Show hint"
- **THEN** the two lines stand apart, the word wraps inside the box, the asterisks are shown as typed, and the page has no horizontal scroll

#### Scenario: web-content-items/R32-S9 The lesson preview page is unchanged
- **GIVEN** a lesson whose items have limits and hints
- **WHEN** the teacher opens the lesson preview page (web-content-items/R22)
- **THEN** it shows no attempt line, no "Show hint" and no hint text

### Requirement: R29 The attempts and hint fields in Russian, on phones and by keyboard
The attempts and hint texts SHALL exist in English and Russian. The fields SHALL fit from 360 CSS px without horizontal scroll, work by keyboard and tie each error to its field. The editor's two save buttons SHALL have different names, the item form's sticky footer SHALL NOT cover the new fields, and nothing under the pointer SHALL move when the note beside the button comes or goes.

#### Scenario: web-content-items/R29-S1 The texts in Russian
- **GIVEN** the UI language `ru`
- **WHEN** an auto-checked item and a theory item are opened, a limit and hint are changed, saved, the hint made too long, and the box's button pressed
- **THEN** the headings read «Подсказка и попытки» and «Подсказка», the fields «Число попыток» with «Без ограничения» and «Подсказка для учеников (необязательно)», the help texts «После последней попытки ученики видят правильный ответ. Кто уже использовал столько попыток, не сможет отправить ответ снова.» and «До 500 символов. Пустое поле удаляет подсказку.», the buttons «Сохранить подсказку и попытки», «Сохранить подсказку» and «Показать подсказку», the line «Попытка 1 из 3», the error «Подсказка длиннее 500 символов. Сократите её.», the notes «Есть несохранённые изменения» and «Сохранено», and the announcement «Изменения сохранены.»
- **AND** U+00A0 joins «не» to «сможет», «500» to «символов», «и» to «попытки» and «из» to the number

#### Scenario: web-content-items/R29-S2 At 360 CSS px, with wider text
- **GIVEN** the editor view at 360 CSS px of an auto-checked item with a long hint, `en` and `ru`, with the letter spacing widened
- **WHEN** the form, an error under each field and the box with the hint shown are on screen
- **THEN** the page has no horizontal scroll, the fields are one column, the button's words wrap and are not cut, the note stands on its own line, and each control is at least 24 CSS px high

#### Scenario: web-content-items/R29-S3 By keyboard
- **GIVEN** at 80rem and wider, and in a second run at 360 CSS px, an auto-checked item
- **WHEN** the teacher tabs from the item form's "Save", chooses a limit with the keys, types a hint with Enter for a new line, tabs to the button, presses it, and then tabs to "Show hint" and presses it
- **THEN** the order is the select, the textarea, the button and then the box; Enter in the textarea only adds a line and sends nothing
- **AND** after the answer focus is on the button, and after "Show hint" on the hint text

#### Scenario: web-content-items/R29-S4 The two save buttons have different names
- **GIVEN** an auto-checked item and a theory item, `en` and `ru`
- **WHEN** the editor is shown
- **THEN** exactly one button is named "Save" («Сохранить»), and the other is named "Save hint and attempts" or "Save hint" («Сохранить подсказку и попытки», «Сохранить подсказку»)

#### Scenario: web-content-items/R29-S5 An error is tied to its field
- **GIVEN** errors at both fields
- **WHEN** the fields are read
- **THEN** each has `aria-invalid="true"` and an `aria-describedby` that includes its own error text and its help text
- **AND** a press that succeeds removes the marks

#### Scenario: web-content-items/R29-S6 The note moves nothing
- **GIVEN** an auto-checked item at 80rem and wider, and in a second run at 360 CSS px scrolled to the end of the page
- **WHEN** the note goes from absent to "Unsaved changes", to "Saved", and to absent
- **THEN** the settings button, the box below it, and the item form's footer and buttons keep their positions

#### Scenario: web-content-items/R29-S7 The footer does not cover the settings
- **GIVEN** an item with a textarea taller than the window, at 1280x800 and at 360x640
- **WHEN** the select, the textarea and the button of the settings are focused in turn
- **THEN** none of them is hidden behind the item form's footer or the tab bar

## MODIFIED Requirements

### Requirement: R8 Saving an item, leaving with unsaved changes and the student preview

A registered type's editor SHALL save title and content only on Save (hint, attempts: R25): a footer with Save, Discard and a note; a saved item's Save sends one `PATCH`; a draft's footer is R15, R16. A failure keeps what was typed unless the session ended or the lesson is gone. Leaving unsaved changes in ways the page controls SHALL first ask "Discard changes?" unless the action confirms itself or the item is gone. "How students see it" SHALL show the type's `View` over `project(draft)`.

#### Scenario: web-content-items/R8-S1 The footer of an editor with no unsaved changes
- **GIVEN** a selected theory item with no hint and no unsaved changes at 80rem and wider, UI language `en`, and in a second run `ru`
- **WHEN** the editor is shown
- **THEN** after the type's editor a footer holds the primary button "Save" («Сохранить»), the secondary button "Discard" («Сбросить»), natively disabled, and the muted note "Saved" («Сохранено») with the `check` icon
- **AND** the note is not a live region and has no `role`
- **AND** the tab order in the pane after the head's buttons is the checkbox "Hidden from students" («Скрыт от учеников», web-content-items/R23), the Title field, the textarea, "Save" (the disabled "Discard" is skipped), the field "Hint for students (optional)" («Подсказка для учеников (необязательно)»), the button "Save hint" («Сохранить подсказку»), then the links and scroll regions inside the "How students see it" box (for a type checked automatically the select "Number of attempts" comes before the hint field, web-content-items/R25)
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
- **THEN** below the head it shows, in one column, the Title field, the textarea, the footer, the hint form of web-content-items/R25 (heading, field, "Save hint"), the muted small line "Theory" («Теория», the entry's full name), then the heading "How students see it" («Как это увидят ученики») and the box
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
