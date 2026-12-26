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

#### Scenario: web-content-items/R8-S40 Text typed after the 200 and before the screen updates is kept
- **GIVEN** a theory item with the version 3 whose text "Hello" was changed to "Hello!", the `PATCH` held, and the teacher typing "?" at the end of the text while it is held
- **WHEN** the `PATCH` answers 200 with the version 4 and the text "Hello!", and before the screen has updated for that answer the teacher types "." at the end of the text, and in a second run "Hi" in the empty Title field
- **THEN** the textarea holds "Hello!?." (in the second run "Hello!?", with the Title field holding "Hi"), the note reads "Unsaved changes", and the head and the row show the saved "Hello!"
- **AND** the next press of "Save" sends one `PATCH` with `{"version": 4, "title": null, "payload": {"text": "Hello!?."}}` (in the second run `{"version": 4, "title": "Hi", "payload": {"text": "Hello!?"}}`), so it meets no 409 `VERSION_CONFLICT` for the teacher's own Save

### Requirement: R16 The first Save of a draft creates the item

The first Save of a draft SHALL send one `POST` with the type, the payload and the title (the title only when it is not null) under the one in-flight guard. On 201 the item is appended last, the draft is cleared, `?item` is replaced by the new id and focus goes to the editor heading. A 400 is placed at the fields as for a `PATCH`; a 409 `ITEM_LIMIT_REACHED`, a 5xx and a network failure show a footer banner and keep the draft; a 404 where the part has left takes it to the gone state.

#### Scenario: web-content-items/R16-S1 Save sends one POST and shows its busy state
- **GIVEN** the draft of R15-S1 open in "Vocabulary" at 80rem and wider, the Title field typed as "Intro" and the `Editor`'s input "Value" typed as "x", the `POST` held, and in a second run the Title field left empty
- **WHEN** the teacher presses "Save", and presses it again while the request is held
- **THEN** when the `Editor`'s check finds nothing (R7-S15), exactly one `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items` is sent, with the body `{"type": "stub-draft", "payload": {"value": "x"}, "title": "Intro"}`, and in the second run the body `{"type": "stub-draft", "payload": {"value": "x"}}` with no `title` key (a Theory create keeps its body of R2-S13)
- **AND** while it is held "Save" reads "Saving…" with `aria-busy="true"`, is natively disabled and keeps its width, "Discard" is natively disabled, the note keeps "Not saved yet", the fields stay editable, and the draft row and `?item=new` are unchanged
- **AND** an untouched draft is saved the same way: the press sends its `draftPayload` as it is

#### Scenario: web-content-items/R16-S2 A 201 appends the item, selects it and focuses the heading
- **GIVEN** the Save of R16-S1 answered 201 with the item (the title "Intro", the version 1) in "Vocabulary" with two items, at 80rem and wider, UI language `en`
- **WHEN** the answer arrives
- **THEN** the draft row has become the saved row of the item, so "Vocabulary" shows three rows, the third selected with the entry's short name and its outline text, and no row reads "Not saved yet"; the count reads "3 items"
- **AND** `?item` is replaced by the new id (the history length does not grow), the pane shows the head "Item 3 of 3 in “Vocabulary”" with "Up", "Down" and "Delete", the heading "Intro", the footer note "Saved" with the `check` icon, "Discard" disabled, and the "How students see it" box with the `View` in place of the muted line, and focus is on the editor heading (R14's target), not on `<body>`, when it was on "Save" or the body at the answer (a field keeps it, R16-S12)
- **AND** the hidden status "Item added." («Элемент добавлен.») is announced, with no visible success banner, and the next Save is a `PATCH` with `"version": 1`

#### Scenario: web-content-items/R16-S3 On phones the 201 keeps the history entry of the draft
- **GIVEN** the draft of R15-S3 opened at 360 CSS px by a pick that pushed an entry with the marker, and the Save answering 201
- **WHEN** the answer arrives, and then the teacher presses the title bar's back button
- **THEN** `?item=new` was replaced by the new id with the marker kept, the editor view shows the saved item, and focus is on its heading
- **AND** the back button goes back one history entry to the outline (the history length does not grow), where the new row is shown and focus is on it, as R1-S25 says

#### Scenario: web-content-items/R16-S4 The 201 selects the new item once and drops no id
- **GIVEN** the Save of R16-S1 held at 80rem and wider, and in a second run the teacher having pressed the item row of another part before the answer
- **WHEN** the 201 arrives
- **THEN** the page makes exactly one history replace, from `?item=new` to the new id, and no other replace: the unknown-id rule of R1-S17 does not remove `?item` in between, so the new item is selected and the editor pane shows it, not the prompt
- **AND** in the second run the press of the other row had asked "Discard changes?" first (R16-S11), so the case is that answer: with "Keep editing" the 201 acts as above

#### Scenario: web-content-items/R16-S5 A 400 is placed at the fields as for a PATCH
- **GIVEN** the draft of R15-S1 with the Title field typed, the `POST` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.value", "code": "REQUIRED"}, {"field": "title", "code": "TOO_LONG"}]`, and in a second run the same with the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the Title field shows the message of R8-S13 for `TOO_LONG`, the `Editor` receives `errors` `{"payload.value": ["REQUIRED"]}` and shows its own message, as R7-S6 says, and focus is on the first marked control in document order, the Title field
- **AND** no footer banner is shown, the typed title and the payload stay, the row and the note still read "Not saved yet", "Save" is enabled with its idle label, and the draft stays open
- **AND** the next press of "Save" starts with `errors` `{}` again; a payload error that the `Editor` shows only in part follows R7-S14, and one it shows at no control follows R7-S13, both with the banner of R8-S14

#### Scenario: web-content-items/R16-S6 A 409 limit answer shows the limit message in the footer
- **GIVEN** the part "Vocabulary" shown with 49 items while another tab has filled it to 50, the draft of R15-S1 with a filled payload, and the `POST` answered 409 `ITEM_LIMIT_REACHED`; in a second run the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"`, placed as R8-S14 says, reads "You have reached the item limit for this part." («Достигнут предел числа элементов в этой части.»), the typed title and payload stay, the row and the note read "Not saved yet", "Save" is enabled with focus on it, and no row is added
- **AND** the banner is the `errors.ITEM_LIMIT_REACHED` text, not the generic one, and a 400 for the same request would have been answered first (the backend checks the input before the limit)

#### Scenario: web-content-items/R16-S7 A server error or a network failure keeps the draft
- **GIVEN** the draft with a filled payload and the `POST` answered 500, and in a second run a network error
- **WHEN** the teacher presses "Save"
- **THEN** in both runs a danger banner with `role="alert"` reads "Something went wrong. Please try again." above the note and the buttons (below 64rem in the page flow above the sticky footer, R8-S32), the typed title and payload stay, no row is added, and "Save" is enabled with its idle label and focus on it
- **AND** the next press of "Save" removes the banner as the request starts and sends the request again

#### Scenario: web-content-items/R16-S8 A 404 takes the draft to the gone state
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, a draft open in "Words" with its title and payload typed, "Words" deleted in another tab so the `POST` answers 404 `NOT_FOUND`; in a second run the whole lesson deleted in another tab, so the parts request after the 404 answers 404 too
- **WHEN** the teacher presses "Save"
- **THEN** the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its draft row, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and the editor pane shows the state of R8-S19 with the typed title and payload kept, `?item=new` kept, the banner of R8-S19 and the button "Close item" with focus on it
- **AND** "Close item" drops the draft, the selection and `?item`, shows no second alert and sends no request, and moves focus to the head of the part after "Words" (else the previous part's head, else "Add part"), as R1-S39 and R3-S28 say, never to `<body>`
- **AND** in the second run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`, and in neither run is a "Save" left that can never succeed
- **AND** the banner of R8-S19 is reused as it is, "This item no longer exists, so the changes cannot be saved. Copy the text if you need it.", though a draft never existed as an item: no new string is added, and the bundle test of R15-S8 counts none

#### Scenario: web-content-items/R16-S9 The session ends during the first Save
- **GIVEN** a logged-in teacher with an edited draft
- **WHEN** the `POST` is answered with 401
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R16-S10 The first Save and the other requests exclude each other
- **GIVEN** the draft open at 80rem and wider and the `POST` held; in a second run a move or a create of another item held and the draft open
- **WHEN** in the first run the teacher presses "Add item" of any part, a row of another part, "Up" or "Delete" of a part head, and in the second run presses "Save"
- **THEN** in the first run no request besides the held `POST` is sent and no dialog or picker opens, and in the second run no `POST` is sent and the draft stays; the buttons are not disabled by the guard, so focus is not lost
- **AND** the guard is the one of R2-S26 and R3-S26: it covers every item request of any part and excludes part actions

#### Scenario: web-content-items/R16-S11 Leaving while the first Save runs asks, and a late answer only appends the row
- **GIVEN** the draft open at 80rem and wider with "Save" pressed and the `POST` held; in a second run at 360 CSS px with the same Save held
- **WHEN** the teacher presses the row of another item (in the second run the title bar's back button) and activates "Discard changes", and the `POST` then answers 201
- **THEN** the press opens the "Discard changes?" dialog of R8-S10, since the draft counts as unsaved until its Save answers 201, and "Discard changes" leaves as R17-S3 (the other item selected) or R17-S7 (the outline) says
- **AND** the draft does not return and the pane is not reopened: the 201 only appends the item last in its part and the part's count grows, "Item added." is announced, `?item` and focus stay where the leave put them, and no row is selected by the answer
- **AND** the draft's row shown before the answer leaves with the draft, and the appended row is the saved one
- **AND** a 400, 409, 404 or 500 after the leave is dropped: no banner, no field error, no list request and no focus change; a 401 still runs the session-ended flow
- **AND** "Keep editing" in place of "Discard changes" keeps the draft open, and the answer then acts as R16-S2 and R16-S5 to R16-S8 say; while the dialog is open the answer moves no focus

#### Scenario: web-content-items/R16-S12 Text typed while the first Save runs is kept as unsaved changes
- **GIVEN** the draft of R16-S1 at 80rem and wider with the `POST` held and the teacher typing "!" at the end of the Editor's input "Value" (typed "x") while it is held, with focus in that input; in a second run the teacher typing in the Title field; in a third run focus left on "Save" and nothing typed
- **WHEN** the `POST` answers 201 with the item (the title "Intro", the version 1, the payload `{"value": "x"}`)
- **THEN** the row and the head show the saved item, the input holds "x!" (in the second run the Title field holds the typed title), the note reads "Unsaved changes", and the next Save is a `PATCH` with `"version": 1` and the typed values, as R8-S6 says for a saved item
- **AND** focus stays in the field the teacher was typing in, as R8-S5 says, and moves to the editor heading only when it was on "Save" or the body (the third run)
- **AND** `?item` is replaced by the new id once, as R16-S4 says

#### Scenario: web-content-items/R16-S13 A 404 where the part still exists shows the generic banner
- **GIVEN** the draft of R15-S1 open in "Words" with a filled payload, the `POST` answered 404 `NOT_FOUND`, and the parts list requested again still holding "Words"
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner with `role="alert"` reads "Something went wrong. Please try again." above the note and the buttons, the typed title and payload stay, the draft and `?item=new` stay, no row is added, and "Save" is enabled with its idle label and focus on it, as R16-S7 says
- **AND** no gone state is shown and "Close item" does not appear, and the next press of "Save" removes the banner and sends the request again

#### Scenario: web-content-items/R16-S14 Text typed after the 201 and before the screen updates is kept
- **GIVEN** the draft of R16-S1 at 80rem and wider with the `POST` held, and the teacher typing "!" at the end of the Editor's input "Value" (typed "x") while it is held
- **WHEN** the `POST` answers 201 with the item (the title "Intro", the version 1, the payload `{"value": "x"}`), and before the screen has updated for that answer the teacher types "?" at the end of "Value", and in a second run "s" at the end of the Title field
- **THEN** the input holds "x!?" (in the second run "x!", with the Title field holding "Intros"), the note reads "Unsaved changes", and the row and the head show the saved item
- **AND** the next press of "Save" sends one `PATCH` with `{"version": 1, "title": "Intro", "payload": {"value": "x!?"}}` (in the second run `{"version": 1, "title": "Intros", "payload": {"value": "x!"}}`)
