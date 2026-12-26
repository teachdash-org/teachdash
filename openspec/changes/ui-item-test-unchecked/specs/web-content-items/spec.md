## MODIFIED Requirements

### Requirement: R25 The teacher sets the number of attempts and a hint of an item
The editor of a saved item of a registered type SHALL have the field "Hint for students (optional)", for an item checked automatically (web-item-test R7) also the select "Number of attempts", and one own button that saves the changed fields with `PUT` or `DELETE` on `.../items/{itemId}/attempts` and `/hint`; a failure keeps the typed value and shows at its field. These controls SHALL stand between the footer and the preview, whatever Tab list another capability gives.

#### Scenario: web-content-items/R25-S1 A type checked automatically has both fields
- **GIVEN** at 80rem and wider, UI language `en`, a saved item of each of the types gap-fill, dropdown, gap-fill-word-box, test (not unchecked), true-false, numeric, matching, reorder, sort and label-pictures, one per run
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

### Requirement: R32 The preview box shows the attempt line and the hint button
Under the type's view the "How students see it" box of a saved item SHALL show "Attempt 1 of N" when the item is checked automatically (web-item-test R7) and a limit is chosen, and the button "Show hint" when the typed hint is not blank; pressing it SHALL show the hint in its place. Both SHALL follow the typed values, saved or not, and the box SHALL send nothing.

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
