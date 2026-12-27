# Spec Delta

## MODIFIED Requirements

### Requirement: R1 The teacher adds a picture labels item and edits its picture rows

The client SHALL register the type `label-pictures` (15th entry, group "Order and match"; a draft until its first Save). The Editor SHALL hold 2 to 12 picture rows ("Label", optional alt text, one image) with "Up", "Down", "Remove picture" and "Add picture". A row without a file shows the upload control; with one, a thumbnail and "Replace picture". The outline row reads "n pictures: first label".

#### Scenario: web-item-label-pictures/R1-S1 The registry entry of the type
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entry of `label-pictures` is read, `initialPayload` is called with "en" and "ru" and `draftPayload` is called twice
- **THEN** it is the fifteenth entry (index 14), its names are the keys `items.types.labelPictures.short`, `.full` and `.description` ("Labels", "Picture labels", "The student gives each picture its label."; «Подписи», «Подписи к картинкам», «Ученик подписывает каждую картинку.») and its icon is `tLabelPictures`
- **AND** `initialPayload` returns `null`, each call of `draftPayload` returns a new `{"mode": "type", "pictures": []}`, and the entry has no `answerBody`, and it has a `check` and an `AnswerResult` (R5 to R7)
- **AND** the picker lists it in the group "Order and match" after "Sorting into columns"

#### Scenario: web-item-label-pictures/R1-S2 A pick opens a draft with two empty rows
- **GIVEN** the lesson page of a course with the content language `en`, a part with no item and the picker open, UI language `en`, and in a second run `ru`
- **WHEN** the teacher activates "Picture labels" («Подписи к картинкам»), and then, having touched nothing, chooses another item
- **THEN** no create request is sent (the only requests are the limits requests of the upload controls), and below "Title (optional)" the pane shows the group "Mode" with "Type the label" checked, then the group "Pictures" («Картинки») with the hint "Add 2 to 12 pictures." («Добавьте от 2 до 12 картинок.», with a no-break space before «картинок»), the rows "Picture 1" and "Picture 2" («Картинка 1», «Картинка 2»), "Add picture" and the counter "Pictures: 2 of 12"
- **AND** each row has "Up", "Down" and "Remove picture" (both "Remove picture", "Up" of the first and "Down" of the last are disabled), an empty frame with the picture icon, the empty field "Label", the button "Add accepted answer", the empty fields "Caption (optional)" and "Alt text (optional)", the latter with the hint "Read by screen readers. Do not name the label.", the three fields with the content `lang`, and then the upload control for images labelled "Picture file" («Файл картинки»), in this order
- **AND** under "How students see it" stands the muted line of a draft (web-content-items R15-S2), and choosing the other item asks no question

#### Scenario: web-item-label-pictures/R1-S3 A successful upload shows the thumbnail and moves the focus to "Replace picture"
- **GIVEN** the draft of R1-S2 with a fake upload, focus on "Choose file" of picture 1 or inside its control, and in a second run focus on `<body>` when the upload ends
- **WHEN** an image is picked in picture 1 and the upload succeeds with the id F1
- **THEN** the upload control of that row is gone, the row's frame holds an image with the `src` `/api/media/<F1>`, and the quiet button "Replace picture" («Заменить картинку») stands in the control's place with the focus on it
- **AND** a polite status reads "Picture 1 uploaded." («Картинка 1 загружена.»), and the draft is unsaved

#### Scenario: web-item-label-pictures/R1-S4 Focus elsewhere stays where it is after an upload
- **GIVEN** an upload running in picture 1, and the teacher typing in the "Label" of picture 2
- **WHEN** the upload succeeds
- **THEN** focus and the caret stay in that input, and "Picture 1 uploaded." is announced

#### Scenario: web-item-label-pictures/R1-S5 The first Save creates the item, against the real backend
- **GIVEN** the draft of R1-S2 over the real backend
- **WHEN** the teacher uploads an image in each row, types the labels "a red bus" and "a black cab" and the alt text "A red double-decker bus" for the first, and presses "Save"
- **THEN** one `POST` is sent with exactly `{"type": "label-pictures", "payload": {"mode": "type", "pictures": [{"mediaId": "<F1>", "label": "a red bus", "alt": "A red double-decker bus"}, {"mediaId": "<F2>", "label": "a black cab"}]}}` and no `title` key, the answer is 201, the footer reads "Saved", `?item=` holds the new id and the row reads "Labels" with "2 pictures: a red bus"
- **AND** in a Russian course the labels «Ёлка» and «Ёж» are sent and shown character by character

#### Scenario: web-item-label-pictures/R1-S6 A stored item opens with its pictures and no upload control
- **GIVEN** a stored item of the type `label-pictures` with three pictures
- **WHEN** the teacher opens it
- **THEN** each row shows its thumbnail, "Replace picture", its label and its alt text, no upload control is rendered and no limits request is sent
- **AND** the footer reads "Saved": opening changes nothing
- **AND** in further runs stored items with `extraLabels: []`, one in "drag" and one in "type", open the same way: the rows are rendered once, "Saved" is read, and typing in a label keeps the input mounted and the caret in it

#### Scenario: web-item-label-pictures/R1-S7 "Replace picture" opens the control and "Keep the current picture" closes it
- **GIVEN** the stored item of R1-S6, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Replace picture" of picture 2, and then "Keep the current picture" («Оставить текущую картинку»)
- **THEN** after the first press the row shows its upload control and the quiet button "Keep the current picture", "Replace picture" is gone, the thumbnail stays and focus is on "Choose file"
- **AND** after the second the control is gone, "Replace picture" is back with the focus on it, and the footer still reads "Saved"

#### Scenario: web-item-label-pictures/R1-S8 A successful replacement changes only the picture
- **GIVEN** the stored item of R1-S6 with the control of picture 2 open
- **WHEN** another image is uploaded with the id F9, and "Save" is pressed
- **THEN** the control closes, the thumbnail shows `/api/media/<F9>`, "Picture 2 uploaded." is announced, the label and the alt text of the row are unchanged
- **AND** the `PATCH` payload has `mediaId` F9 for the second picture and the other pictures as stored
- **AND** a second replacement of the same picture announces "Picture 2 uploaded." again: the status text changes although the words are the same

#### Scenario: web-item-label-pictures/R1-S9 "Add picture" adds a row up to 12
- **GIVEN** an editor with 11 rows
- **WHEN** the teacher presses "Add picture"
- **THEN** the row "Picture 12" is added with empty fields and its upload control, focus is on its "Choose file", the counter reads "Pictures: 12 of 12" and "Add picture" is disabled

#### Scenario: web-item-label-pictures/R1-S10 "Up" and "Down" move a whole row
- **GIVEN** a stored item with the pictures A, B and C, with their labels and alt texts
- **WHEN** the teacher presses "Down: Picture 1", and then "Save"
- **THEN** the rows stand B, A, C, each with its thumbnail, label and alt text, named "Picture 1" to "Picture 3" by position, focus is on "Down" of the moved row, and the payload holds the pictures in that order
- **AND** a row moved to the first position has the focus on its "Down", and one moved to the last on its "Up"

#### Scenario: web-item-label-pictures/R1-S11 "Remove picture" asks first
- **GIVEN** a stored item with three pictures, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Remove picture 2", presses "Keep picture" («Оставить картинку»), presses "Remove picture 2" again and confirms "Remove picture" («Удалить картинку»)
- **THEN** each press opens a dialog "Remove picture 2?" with "Picture 2, its label and alt text are removed from the editor. The item changes when you save."; "Keep picture" changes nothing and returns focus to the button
- **AND** after the confirmation the row is gone, focus is on the "Label" of the row in its place (of the row before when the last one is removed), the other rows are renumbered, the counter reads "Pictures: 2 of 12" and both "Remove picture" buttons are disabled

#### Scenario: web-item-label-pictures/R1-S12 The outline row counts the pictures and shows the first label
- **GIVEN** `outlineText` (a unit test) with 2, 5 and 21 pictures whose first label is "cat", a first picture without a label, and `null` and unknown payloads, UI language `en`, then `ru`
- **WHEN** it is called
- **THEN** it returns "2 pictures: cat", "5 pictures: cat" and "21 pictures: cat" («2 картинки: cat», «5 картинок: cat», «21 картинка: cat»), "2 pictures" for the unlabelled first picture, and "" for the others, so the row shows the type name alone
- **AND** the row shows the icon `tLabelPictures`, "Labels" («Подписи») and the whole text, wrapping and never clamped

#### Scenario: web-item-label-pictures/R1-S13 A thumbnail that cannot be loaded keeps its frame
- **GIVEN** a stored item whose second picture's file request fails, UI language `en`, and in a second run `ru`
- **WHEN** the teacher opens it
- **THEN** that frame keeps its 4:3 size and shows the picture icon and "The picture could not be loaded." («Картинку не удалось загрузить.»), with no retry button, and "Replace picture" works as usual
- **AND** a loaded thumbnail is named by the row's alt text, or "Picture n" without one, and never by the label

#### Scenario: web-item-label-pictures/R1-S14 The editor fits 360 px
- **GIVEN** an item with 100-character labels, an unbroken word in one of them, a row without a file and a row with its replacement control open, at 360 CSS px, UI language `en`, and in a second run `ru` (`phone-chrome` and `phone-safari`)
- **WHEN** the editor is shown
- **THEN** in each row the thumbnail stands above the fields, the row's buttons and counters wrap, and the page has no horizontal scroll

#### Scenario: web-item-label-pictures/R1-S15 Discard and "Load saved version" set the rows back
- **GIVEN** a stored item with changed labels, a removed row and a replaced picture; in a second run the Save is answered 409 `VERSION_CONFLICT` and the server holds other pictures (a component test)
- **WHEN** the teacher confirms "Discard changes", and in the second run presses "Load saved version"
- **THEN** the rows show the stored, or in the second run the server's, pictures, labels and alt texts, no replacement control is open, no field is marked and the footer reads "Saved"

### Requirement: R2 The mode, the extra labels, uploads and Save

The Editor SHALL offer the modes type, pick and drag, with up to 5 extra labels in the last two; the type mode drops them and says so. A running upload disables Save. On Save the client SHALL check files, unfinished replacements and blank or (non-"type") repeated labels, sending nothing on a failure. A blank alt and empty `extraLabels` are omitted. Server errors show at their control, else in the banner. A file message goes on a new file or "Keep the current picture"; others on the next Save.

#### Scenario: web-item-label-pictures/R2-S1 The mode group and its hint
- **GIVEN** a picture labels editor, UI language `en`, and in a second run `ru`
- **WHEN** the teacher chooses each mode in turn
- **THEN** the group "Mode" («Режим») holds the radios "Type the label", "Pick from a list" and "Put labels on pictures" («Вписать подпись», «Выбрать из списка», «Разложить подписи по картинкам») and under them the hint of the checked one: "Students type a label under each picture.", "Students pick a label from a list under each picture." or "Students select a label, then a picture." (Russian as design.md "Copy")
- **AND** the group "Extra labels" («Лишние подписи») with "Add extra label" and "Extra labels: 0 of 5" is shown after the pictures in "pick" and "drag" and not rendered in "type"

#### Scenario: web-item-label-pictures/R2-S2 Extra labels are added and removed
- **GIVEN** an editor in the mode "pick" with no extra label
- **WHEN** the teacher presses "Add extra label" until five stand, types "a ferry" in the first, and then removes rows one by one with their remove icon buttons
- **THEN** each added input is named "Extra label n", takes the focus and has the content `lang`; at five "Add extra label" is disabled and the counter reads "Extra labels: 5 of 5"
- **AND** a remove button is named "Remove label: a ferry", or "Remove label: Extra label n" for a blank one, removes at once, and puts focus on the input that took its place, else the one before, else "Add extra label"

#### Scenario: web-item-label-pictures/R2-S3 The mode group warns before extra labels are removed
- **GIVEN** an editor in "pick" or "drag", UI language `en`, and in a second run `ru`
- **WHEN** it has no extra label row, then one, then none again
- **THEN** only while a row exists the Mode group shows "The typing mode removes the extra labels." («В режиме ввода лишние подписи удаляются.»), and the group is described by it

#### Scenario: web-item-label-pictures/R2-S4 Switching to the type mode removes the extra labels and switching back restores them
- **GIVEN** a stored "pick" item with the extra labels "a ferry" and "a tram", UI language `en`, and in a second run `ru`
- **WHEN** the teacher moves to "Type the label" with an arrow key, and then back to "Pick from a list"
- **THEN** at once the "Extra labels" group is gone, no dialog opens, and a note with the info icon reads "Extra labels were removed: typing mode has none. Switch back to restore them." (Russian as design.md "Copy"), which is also announced politely
- **AND** after switching back the note is gone, both extra labels stand in their order, and the footer reads "Saved"
- **AND** switching between "pick" and "drag" keeps the extra labels and shows no note

#### Scenario: web-item-label-pictures/R2-S5 A Save in the type mode sends no extra labels, and what is kept after it
- **GIVEN** the item of R2-S4 switched to "Type the label"
- **WHEN** the teacher presses "Save", and after it succeeded switches to "Pick from a list"; in a second run the teacher instead saves, changes a label, confirms "Discard changes" and switches to "Pick from a list"; in a third the "Discard" is confirmed right after the switch to "type"
- **THEN** the `PATCH` payload has `mode` "type" and no `extraLabels` key
- **AND** in the first run both kept labels return and the item is unsaved
- **AND** in the second run no extra label returns: every confirmed "Discard changes" or "Load saved version" starts the Editor again and drops the kept labels
- **AND** in the third run the stored "pick" mode and its two extra labels are shown

#### Scenario: web-item-label-pictures/R2-S6 The payload omits a blank alt and empty extra labels
- **GIVEN** an editor in "pick" whose rows have files and the alt texts "", "   " and a single U+00A0, with no extra label row (a component test over a stubbed save)
- **WHEN** the teacher types the labels "  Spaced  ", "<b>Ёж</b>" and "Еж" and presses "Save"
- **THEN** the payload has exactly `mode` and `pictures`; the first two pictures have exactly `mediaId` and `label`, the third also `"alt": "\u00a0"`, and the labels are sent as typed
- **AND** the fields keep the typed text

#### Scenario: web-item-label-pictures/R2-S7 Save of the empty draft shows the messages and sends nothing
- **GIVEN** an untouched draft, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** nothing is sent; each row shows "Enter the label." («Введите подпись.») under "Label" and "Upload a picture." («Загрузите картинку.») under its upload control, both marked invalid
- **AND** focus is on the "Label" of picture 1; with the label of picture 1 filled in, the next Save puts focus on the upload area of picture 1, which is a group named "Picture 1 Picture file" («Картинка 1 Файл картинки»), with `aria-invalid="true"` and described by the message
- **AND** a successful upload in picture 2 removes its "Upload a picture." and the mark of its upload area at once, while its "Enter the label." stays

#### Scenario: web-item-label-pictures/R2-S8 Blank and repeated labels are found at the later one, by exact match
- **GIVEN** the client check (a unit test) and an editor in "pick" with files in every row
- **WHEN** "Save" is pressed with the labels "cat", "cat", "cat" and extra labels "fish", "cat", "fish", " "; in a second run with the labels "Cat", "cat", " cat" and the extras "CAT", "Ёлка", "елка"
- **THEN** the first run sends nothing and shows "This label repeats an earlier one. Each label must differ." under pictures 2 and 3, "This label is already used. Extra labels must differ from all labels." under extra labels 2 and 3, and "Enter the label or remove it." under extra label 4
- **AND** the second run sends the request; a label over 100 characters is not compared for repeats, and the check gives no length message; fewer than 2 pictures give the list message "Add at least 2 pictures."

#### Scenario: web-item-label-pictures/R2-S9 Messages stay with their rows, and a file message goes with a new file
- **GIVEN** the messages of R2-S7 on a draft with three rows
- **WHEN** the teacher types in a marked field, moves a row, removes another, uploads an image in a remaining row and presses "Save" again
- **THEN** until that press each text field's message and mark stays, moves with its row and leaves with a removed row
- **AND** each file message and mark does the same, except that the row that got a file loses its own at once
- **AND** at that press the messages are built anew; "Discard changes" and "Load saved version" remove them

#### Scenario: web-item-label-pictures/R2-S10 A running upload holds Save
- **GIVEN** a stored item with an unsaved label change and an upload held in one row
- **WHEN** the teacher presses "Save" and Enter in a label field
- **THEN** "Save" is disabled, the footer note reads "Wait for the upload to finish", nothing is sent, and the fields and the row buttons stay usable
- **AND** the control's progress is the only message at that picture

#### Scenario: web-item-label-pictures/R2-S11 Two uploads at once
- **GIVEN** uploads held in pictures 1 and 2
- **WHEN** the one of picture 1 ends, and then the one of picture 2
- **THEN** after the first "Save" is still disabled, and after the second it is enabled

#### Scenario: web-item-label-pictures/R2-S12 A row removed during its upload
- **GIVEN** an upload held in picture 3 of three
- **WHEN** the teacher removes picture 3 and confirms, and the held request then ends
- **THEN** the request is aborted, "Save" is enabled at once, and the late result changes no row, the payload or the status text

#### Scenario: web-item-label-pictures/R2-S13 Rows replaced by Discard or "Load saved version" during an upload
- **GIVEN** a stored item with a changed label and an upload held in the open replacement of picture 1; in a second run a Save was answered 409 and the upload was started after it; in a third run only the Title is changed, no label
- **WHEN** the teacher confirms "Discard changes", or presses "Load saved version", and the held request then ends with 201
- **THEN** the request is aborted, the control is closed, "Save" is not held by the upload, and the rows and the payload hold the saved pictures, not the new id
- **AND** in the third run the Title field reads the saved title and the footer reads "Saved"

#### Scenario: web-item-label-pictures/R2-S14 An upload follows its row through "Up" and "Down"
- **GIVEN** an upload held in picture 1 of three, labelled "cat"
- **WHEN** the teacher presses "Down: Picture 1" twice, and the upload then succeeds
- **THEN** the progress stayed with the row labelled "cat", now "Picture 3", that row gets the new file, no other row changes, and "Picture 3 uploaded." is announced

#### Scenario: web-item-label-pictures/R2-S15 A first upload that fails or is canceled
- **GIVEN** a row with no file, in one run an upload that fails and in another one canceled with "Cancel"
- **WHEN** the upload ends, and the teacher presses "Save"
- **THEN** the control shows its own error or "Upload canceled.", the row keeps no file, and "Save" is enabled
- **AND** the press sends nothing and shows "Upload a picture." at that row
- **AND** a successful upload in that row then removes the message and the `aria-invalid` of its upload area, before any further press

#### Scenario: web-item-label-pictures/R2-S16 A replacement that fails or is canceled blocks Save while it is open
- **GIVEN** a stored item with the replacement control of picture 2 open, in one run an upload that fails and in another one canceled with "Cancel", UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save"; then, in one run presses "Keep the current picture" and "Save", and in another uploads successfully and presses "Save"
- **THEN** the old thumbnail and file stay, and the first press sends nothing and shows "The new picture was not uploaded. Upload it or keep the current one." («Новая картинка не загружена. Загрузите её или оставьте текущую.») at the upload area of picture 2, which takes the focus
- **AND** "Keep the current picture", and in the other run the new file, removes that message and `aria-invalid` at once; the next press is sent, with the old file in the first run and the new one in the second
- **AND** a replacement control opened with no upload tried does not block Save

#### Scenario: web-item-label-pictures/R2-S17 "Keep the current picture" during an upload
- **GIVEN** an upload held in the replacement of picture 2
- **WHEN** the teacher presses "Keep the current picture", and the held request then ends
- **THEN** the request is aborted, the control closes with focus on "Replace picture", "Save" is not held by the upload and not blocked by a replacement, and the late result changes nothing

#### Scenario: web-item-label-pictures/R2-S18 A refused file is named at its picture
- **GIVEN** a stored item, the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.pictures[1].mediaId", "code": "INVALID_FORMAT"}]` (a mocked answer), UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save", then replaces the picture successfully; in another run instead presses "Replace picture" and then "Keep the current picture"; in a third replaces it successfully and then tries a further replacement that fails
- **THEN** "Upload this picture again." («Загрузите эту картинку ещё раз.») stands at the upload area of picture 2, which is marked invalid and takes the focus, with no banner
- **AND** the message and the `aria-invalid` go as soon as the new file is in, or "Keep the current picture" is pressed, and a UI language switch does not bring them back (they also go on "Discard changes", "Load saved version" or removal of the row)
- **AND** in the third run the failed replacement shows only the control's own error, with no message of the Editor until the next Save press

#### Scenario: web-item-label-pictures/R2-S19 Other server errors show at their controls or in the banner
- **GIVEN** an editor whose Save is answered 400 (mocked), in separate runs with a code at `payload.pictures[0].label` (`REQUIRED`, `TOO_LONG`, `INVALID_FORMAT`), `payload.pictures[0].alt` (`TOO_LONG`), `payload.pictures[1].mediaId` (`REQUIRED`), `payload.extraLabels[0]` (`REQUIRED`, `TOO_LONG`, `INVALID_FORMAT`), `payload.extraLabels` (`TOO_LONG`), `payload.pictures` (`TOO_SHORT`, `TOO_LONG`), `payload.mode` (`REQUIRED`, `INVALID_FORMAT`) and at an unknown path
- **WHEN** the teacher presses "Save"
- **THEN** each message of design.md "Copy" (else `fieldErrors.<code>`) stands at its field, list or mode group, and the first marked control takes the focus
- **AND** a field or mode error shows no banner; the unknown path, and a list-level error that marks no control, show the footer banner too (web-content-items R7-S14)

#### Scenario: web-item-label-pictures/R2-S20 Leaving the item during an upload
- **GIVEN** a stored item with no unsaved change and an upload held in an open replacement
- **WHEN** the teacher chooses another item
- **THEN** no question is asked, the request is aborted and the other item's "Save" is not held

#### Scenario: web-item-label-pictures/R2-S21 A pick item with extra labels is saved and reopened, against the real backend
- **GIVEN** a stored item of the type `label-pictures` in the mode "type", against the real backend
- **WHEN** the teacher chooses "Pick from a list", adds the extra label "a ferry", presses "Save" and reloads the page
- **THEN** one `PATCH` is sent with the `version`, `mode` "pick", the stored pictures and `extraLabels` ["a ferry"], and after the reload the editor shows the same values with "Saved"

### Requirement: R3 The interactive view of the type and pick modes

"How students see it", the lesson preview and the student page SHALL show the pictures in order in 4:3 frames, one column below 28rem, else two, each named by its alt text or "Picture n", never its label. Type mode has a text input per picture, pick mode a select of the shuffled labels. Without `onAnswer` state is local, nothing is sent, and it resets when the mode, pictures or labels change; with it the answer frame controls the view (R5, R6).

#### Scenario: web-item-label-pictures/R3-S1 The projection gives no label next to a picture
- **GIVEN** `project` (a unit test) with payloads in the three modes, one with a picture without a `mediaId`, a blank alt, a blank label and a blank extra label, and with `null` and unknown values
- **WHEN** it is called
- **THEN** it returns `mode`, `pictures` of exactly `url` `/api/media/<mediaId>`, a non-blank `alt` and a non-blank `caption`, for the pictures with a file in stored order, and in "pick" and "drag" `labels`: all non-blank labels and extra labels in an order that depends only on the texts and is not the stored one (rotated when the shuffle equals it)
- **AND** the "type" result has no `labels`, and no call throws

#### Scenario: web-item-label-pictures/R3-S2 The type mode view
- **GIVEN** a saved "type" item with three pictures, in an English and in a Russian course
- **WHEN** the teacher reads "How students see it" and types in an input
- **THEN** the pictures stand in stored order, each with a text input labelled "Label for picture n" (UI language) with `autocomplete="off"` and the content `lang`
- **AND** the typed text stays in the box, no request is sent and no "Check" button exists, whatever its name

#### Scenario: web-item-label-pictures/R3-S3 The pick mode view
- **GIVEN** a saved "pick" item with three pictures and one extra label, UI language `en` in a Russian course
- **WHEN** the labels are picked: the same one for two pictures, then "Choose" again for one of them
- **THEN** each picture has a select labelled "Label for picture n", with the first option "Choose" («Выберите») and then the four shuffled labels with the content `lang`
- **AND** any label can be picked for any number of pictures, "Choose" can be picked again, and nothing is sent
- **AND** although the box has the course's `lang`, "Choose", "Label for picture n" and the image name "Picture n" are under `lang="en"`, and the labels and an alt text under the course's

#### Scenario: web-item-label-pictures/R3-S4 No accessible name gives a label away
- **GIVEN** the view in each of the three modes, one picture with an alt text and one without
- **WHEN** the accessible names are read before any answer
- **THEN** the images are named by the alt text and by "Picture n" («Картинка n»), and no image, input, select or empty drop button has a label text in its name

#### Scenario: web-item-label-pictures/R3-S5 The preview with incomplete rows
- **GIVEN** a saved item being edited, with a new row that has a label but no file, a row with a file and a blank label, and in a second run no row with a file
- **WHEN** the preview updates
- **THEN** the row without a file gives no picture, its label is still in the label list, a blank label is in no list, and the pictures are numbered as shown
- **AND** with no picture the box shows the muted line "The pictures appear here as students will see them." («Здесь появятся картинки, как их увидят ученики.»)
- **AND** in a Russian course with the UI language `en` that line is under `lang="en"`

#### Scenario: web-item-label-pictures/R3-S6 The picture frame while loading and on a failure
- **GIVEN** the view with one picture's request held and another's failing
- **WHEN** it is shown, and the held request then succeeds
- **THEN** each picture stands in a 4:3 frame, uncropped; until loaded the frame shows the muted picture icon, then the image, with no change of the frame's size
- **AND** the failed frame shows the icon and "The picture could not be loaded.", with no retry, and its input or select still works; the images have `loading="lazy"`
- **AND** in a Russian course with the UI language `en` that text is under `lang="en"`

#### Scenario: web-item-label-pictures/R3-S7 The local state resets when the content changes
- **GIVEN** the preview with answers typed or picked
- **WHEN** the teacher in separate runs edits an alt text, edits a label, changes the mode, replaces a picture and presses "Discard"
- **THEN** an alt edit keeps the answers; a label edit keeps the typed texts in "type" and resets the picks and placements in "pick" and "drag"; a changed mode, a changed list of pictures and "Discard" reset the view

#### Scenario: web-item-label-pictures/R3-S8 The preview appears after the first Save
- **GIVEN** a draft with two complete rows, against the real backend
- **WHEN** the teacher presses "Save"
- **THEN** before it the muted draft line stood under "How students see it", and after it the view shows the two pictures

#### Scenario: web-item-label-pictures/R3-S9 The student page and the lesson preview show the view, against the real backend
- **GIVEN** an open lesson holding a saved "pick" item, a student of the course and its teacher
- **WHEN** the student opens the lesson, and the teacher opens the lesson preview
- **THEN** both show the pictures with their selects and each picture file loads; on the lesson preview choosing a label sends nothing, and there is no "Check" button and no result; on the student page the view is in the answer frame (R5), and choosing a label sends nothing
- **AND** the student's lesson answer holds no label next to a picture (item-label-pictures R1)

#### Scenario: web-item-label-pictures/R3-S10 The view fits 360 px and its column
- **GIVEN** the view in "type" and "pick" with 100-character labels, one an unbroken word, at 360 CSS px and in a column of 28rem or more, UI language `en`, and in a second run `ru`
- **WHEN** it is shown
- **THEN** the pictures stand in one column at 360 px and in two from 28rem, DOM and Tab order being the stored order, and the page has no horizontal scroll (a closed native select may clip a long label)

### Requirement: R7 A stored answer is shown in the view and its result is shown by rows

After a send and after a reload the item SHALL show its stored labels in the `View`, found by text in the pool whatever its order, and under "Check" its result: the item result once, then `AnswerResult`, one row per picture with the mark, "Picture n", a thumbnail, "Your label: <text>" ("No label" if none) and "Right answer: <accepted answers>" for a wrong one. It renders nothing when `answer`, `marks` or `acceptedAnswers` do not line up. A changed item shows no rows (web-student-content R5).

#### Scenario: web-item-label-pictures/R7-S1 A correct result has a row for every picture
- **GIVEN** a "pick" item of three pictures labelled "cat", "dog" and "Fox" (the second with the alt text "A small dog"), answered `["cat", "dog", "Fox"]` with the result `correct`, `marks` `["correct", "correct", "correct"]` and `acceptedAnswers` `[["cat"], ["dog"], ["Fox"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** under the item result "Correct" (Russian «Верно») an ordered list named "Result per picture" (Russian «Результат по картинкам») has three rows in the picture order, each with the `right` icon at `--icon-size-small` (`aria-hidden`), the visually hidden word "Correct", "Picture n" (Russian «Картинка n») in weight 600, a thumbnail of that picture and the line "Your label: cat" (Russian «Ваша подпись: cat»), the stored text in a span with the content language as `lang`
- **AND** a correct row has no "Right answer" line, the item result word is the only visible result word, no row is a tab stop, the item has no "Check" button and "Answer again" is the only control after the rows (web-student-content R4-S21 and R8-S1), and each thumbnail is the picture's `url` named by its alt text or "Picture n" (the second by "A small dog"), never by its label

#### Scenario: web-item-label-pictures/R7-S2 A wrong result marks each picture and gives the right label under a wrong one
- **GIVEN** the item of R7-S1 answered `["cat", null, "bird"]` (a stored `null`, which only another API client can leave: the client's `check` never sends one) with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["cat"], ["dog"], ["Fox"]]`, and in a second run a "type" item answered `["  CAT ", "zebra", ""]` with `marks` `["correct", "wrong", "wrong"]`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** under the item result "Not correct" («Неверно») the first row has the `right` icon and "Your label: cat", the second row the `wrong` icon, the hidden word "Not correct", "No label" (Russian «Без подписи», muted) and the muted line "Right answer: dog" (Russian «Правильный ответ: dog»), and the third row the `wrong` icon, "Your label: bird" and "Right answer: Fox"
- **AND** in the second run the first row reads the text as stored (the DOM text keeps its spaces) and has no right-answer line, the second "Your label: zebra" with "Right answer: dog", and the third "No label" with "Right answer: Fox"
- **AND** the stored text and the right label are in spans with the content `lang`, never clipped or ended with an ellipsis, and in a further run whose labels are `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` the rows show them as literal text nodes, with no `b`, `strong`, `a` or formula element
- **AND** the strings are the keys `items.labelPictures.result.perPicture`, `.yourLabel`, `.noLabel` and `.rightAnswer`, not the keys of the other types

#### Scenario: web-item-label-pictures/R7-S3 Rows that do not line up are not drawn
- **GIVEN** the `AnswerResult` of `label-pictures` over content with three pictures (a unit test, one case per row): `marks` null; `marks` of two elements; `acceptedAnswers` of four arrays; `answer` of two elements; `marks` not an array; `marks` `["correct", 5, "wrong"]`; `acceptedAnswers` `[["a"], "b", ["c"]]`; `answer` null; all of them null
- **WHEN** it is rendered for each case
- **THEN** it renders nothing and never throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` of three marks, `acceptedAnswers` of three arrays and `answer` of three elements it renders the rows of R7-S1, and an `answer` element that is `null`, blank or not a string shows "No label", with "Right answer: ..." under it when its mark is wrong

#### Scenario: web-item-label-pictures/R7-S4 The thumbnail keeps the picture's frame and a failed picture still reads
- **GIVEN** the `AnswerResult` of R7-S1 with one picture's request held and another's failing (a component test), and Playwright against the real backend with the files of three pictures
- **WHEN** the result is shown, and the held request then succeeds
- **THEN** each thumbnail stands in the 4:3 frame of the picture view, uncropped, `--thumbnail-width` wide (`width: var(--thumbnail-width); max-width: 100%`), with the muted picture icon until loaded, then the image with `loading="lazy"`, and no change of the frame's size
- **AND** the failed frame shows the icon and "The picture could not be loaded." (the text `items.labelPictures.view.loadFailed`), and its row still reads with its mark, "Picture n" and the lines
- **AND** the thumbnail is its own line under "Picture n", `--thumbnail-width` wide whatever the text length and never wider than the column at 360 CSS px, and every line of a row, the thumbnail included, starts at the x of the word of the item result line (web-student-content R5-S9), asserted by bounding boxes at desktop and at 360 CSS px, with the same line order ("Picture n", thumbnail, "Your label", "Right answer") at both
- **AND** a row with a one-word label ("Your label: cat") and a right answer has a thumbnail whose bounding-box width equals `--thumbnail-width` at desktop and stays inside the column at 360 CSS px
- **AND** a row without `media` (the rows of another type, such as a `ResultRows` case and the matching rows of the teacher's results page) has the same DOM and classes as before and no containment: the `ResultRows` unit test asserts it and, in the browser test, a computed-style check of an existing type's result rows on the teacher's results page, which still shows them, finds no `container-type`

#### Scenario: web-item-label-pictures/R7-S5 A reload shows the stored labels in every mode and the result, against the real backend
- **GIVEN** a lesson with a "type", a "pick" and a "drag" item of three pictures labelled "cat", "dog" and "Fox" (the last two with the extra label "bird"), a fourth item never answered, and a student who has answered the first three with `["cat", "dog", "bird"]` and the like, so that each result is `wrong` (Playwright, `desktop-chromium`, then `phone-chrome` and `phone-safari` once)
- **WHEN** the student reloads the page, and then reloads it again
- **THEN** the inputs hold the stored texts, the selects the stored labels, and the drag item the stored labels on their pictures with the others in the list, after each reload alike, whatever the order of the lists (the backend reshuffles `labels` on every read, so the order of the pool may change between the visits; the answer is placed by text and the order never matters), and "Start again" is enabled
- **AND** each answered item shows its result line and its three rows with the right label under the wrong one, no row is a tab stop, the unanswered item shows an empty view and no result, and each stored result is wrong, so "Check" stays and a press of "Check" without a change sends the stored answer again as one `PUT` (a stored right answer shows no "Check", web-student-content R4-S21)

#### Scenario: web-item-label-pictures/R7-S6 A changed item shows the note, no rows, and a stored label that is gone shows as unlabelled
- **GIVEN** a "pick" item answered `["cat", "dog", "Fox"]` with `itemChanged` true, `marks` and `acceptedAnswers` of three pictures, while the teacher has since renamed "dog" to "pup" (a component test; with the real backend the teacher edits the item through the API), in a second run the item now has four pictures, and in a third run two pictures (the last removed); in a "drag" run an item of three pictures with "dog" placed on picture 2 and renamed "pup" in the pool, and in a "type" run an item of three pictures answered with three texts after a fourth picture was added
- **WHEN** the page is shown, and in the first run the student then presses "Check"
- **THEN** the neutral status message "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.») stands inside the result block above the item result line, picture 2 shows "Choose" (the stored "dog" is not in the pool any more; no mark and no message until a Check) and the other two keep their labels
- **AND** the first run's "Check" shows (web-student-content R4-S23) and sends no request: `check` finds picture 2 unlabelled, marks it "Label this picture." and focuses its select; in a "drag" run the placed "dog" is dropped the same way and its group is marked, and a "type" run keeps every stored text, so only a changed picture count matters there
- **AND** all three runs show the item result line and no rows, also the first, where the units line up; the second run shows the new picture empty and reports the fitted array of four entries through `onAnswer` when the View mounts; the third run shows two pictures and reports the array cut to two, so the next Check is not refused by the backend at `answer`
- **AND** in all three runs, though the mount report changes the frame's value with no student edit (picture 2 to `null`, four entries, cut to two), only the note stands and no "Result of your previous answer" line is shown (web-student-content R5-S11)

#### Scenario: web-item-label-pictures/R7-S7 The teacher's results page shows the same rows, with no View, against the real backend
- **GIVEN** a teacher's results page (web-course-students R6) over an answers payload with a "pick" item in its snapshot, answered wrong as R7-S2's first run, a course whose content language cannot be read (`lang` is `''`), and in a second run a content language `en`, UI language `ru`; the same page against the real backend (Playwright) for a student who sent that answer
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, the result line and the three rows through `AnswerResultItem`, the pictures taken from the projected content with their thumbnails, with no View and no `correct` in the DOM, and with `lang` `''` no span of the rows carries a `lang` attribute, in the second run the label spans carry `en`
- **AND** `AnswerResult` reads its props only (`content`, `answer`, `marks`, `acceptedAnswers`, `lang`), is exported from the type's module for the pages of the teacher's overview (#481) and the homework review (#495), and mounts there with no frame

#### Scenario: web-item-label-pictures/R7-S8 After a result the View stays editable, and a new send replaces the rows
- **GIVEN** the item of R7-S2 shown with its result, in each of the three modes
- **WHEN** the student labels the picture that had no label (picture 2 with "dog" in the first run, picture 3 with "Fox" in the blank run of R7-S2; in the drag mode selects the label and presses "Put here" on it) without sending, and then presses "Check"; in a further run of an item whose result is `correct` the student changes a label, and then puts it back
- **THEN** after the change the rows, the item result and the right labels do not change (the first line of the result block is "Result of your previous answer" while the answer differs from the checked one, web-student-content R5-S6), the View carries no mark, icon or colour of the result, and the live region of the frame is not written; "Check" has the same label and is enabled
- **AND** the second `PUT` carries the new answer, the old result block stays with `aria-busy="true"` while it is held, and when the re-read returns the item result, the marks and the right labels are replaced together and the previous-answer line goes
- **AND** in the `correct` run "Check" is gone before the change, comes back with the change and goes again when the label is put back, with no request (web-student-content R4-S21 and R4-S22), and the previous-answer line stands only while the answer differs
- **AND** when a refused "Check" left unit marks on the edited right answer, the View drops a picture's mark when its value changes (R5-S4, R6-S4), while the frame keeps its unit errors until the next send (web-student-content R4-S24), so "Check" stays shown even when the checked answer is restored, and "goes again" holds only when no unit errors stand; a press then sends one `PUT`

#### Scenario: web-item-label-pictures/R7-S9 "Answer again" empties the View
- **GIVEN** an answered item of each mode with its result, and the student confirms "Answer again" (web-student-content R8)
- **WHEN** the delete succeeds
- **THEN** the View is remounted empty (no text, "Choose" everywhere, no label placed with every label back in the list and "Start again" disabled), the result block and "Answer again" are gone, and the View reports `[null, null, null]` once so that "Check" without a label marks every picture rather than posting `{answer: undefined}` ("Check" is back after "Answer again", also after a right answer, web-student-content R8-S4)
- **AND** focus is where web-student-content R8-S4 puts it ("Check"), never `<body>`, and no selection survives

#### Scenario: web-item-label-pictures/R7-S10 The rows fit a phone screen in English and Russian
- **GIVEN** an item of 12 pictures all wrong, labels of 100 letters (one with no space) among them, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** "Your label: ..." («Ваша подпись: ...») and "Right answer: ..." («Правильный ответ: ...») are stacked lines that wrap anywhere and are not clipped, the item result «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** the rows stand `--space-group` apart and the lines inside a row stand no further apart than `--space-adjacent` (computed styles), and the thumbnails stand on their own line under "Picture n", above the label lines, at both widths

## ADDED Requirements

### Requirement: R8 The teacher adds captions and further answers, and students see captions and accepted answers
The Editor SHALL give each picture an optional caption and, in "type", up to 4 other accepted answers, kept through edits. Save SHALL omit blank captions, empty lists and non-"type" answers, and refuse a blank "type" answer or a repeat in its picture. A mode switch SHALL warn, note and restore the answers; "Remove picture" SHALL mention these texts. The view SHALL show a caption as plain text under its picture, describing its control. A wrong result row SHALL list all accepted answers.

#### Scenario: web-item-label-pictures/R8-S1 The caption and the further answers of a row, in each mode
- **GIVEN** a stored "type" item of two pictures, the first with a caption of two lines and the `otherAnswers` ["sprinted", "jogged"], the second with neither, and stored "pick" and "drag" items with a caption, in an English and in a Russian course, UI language `en`
- **WHEN** the teacher opens each
- **THEN** in the first picture of the "type" item, after "Label", stand the inputs "Other accepted answer 1" and "Other accepted answer 2" with "sprinted" and "jogged", each with a remove button, then "Add accepted answer" with the counter "Other accepted answers: 2 of 4", then "Caption (optional)", a text box two rows high with the hint "Students see it under the picture." and the stored line break, then "Alt text (optional)" and "Replace picture"
- **AND** the second picture has no answer input and no counter, only the button "Add accepted answer", whose accessible name is "Add accepted answer: picture 2"
- **AND** the answer inputs and the caption carry the content `lang`, and a row of the "pick" and "drag" items has "Label", "Caption (optional)" and "Alt text (optional)" and no answer input, button or counter, under the hint "Add 2 to 12 pictures. Each label must differ."

#### Scenario: web-item-label-pictures/R8-S2 Captions and further answers stay with their pictures through other edits
- **GIVEN** a stored "type" item of three pictures, the first with a caption and the `otherAnswers` ["sprinted"], the second with a caption
- **WHEN** the teacher opens it, changes the label of picture 3, presses "Down: Picture 1", replaces the picture of the moved row and presses "Save"
- **THEN** on opening the footer reads "Saved" and nothing is sent
- **AND** the one `PATCH` payload holds, in the new order, each picture's `caption` and `otherAnswers` unchanged with its own label and alt text, the moved picture with its new `mediaId`, and no `caption` or `otherAnswers` key on a picture that had none

#### Scenario: web-item-label-pictures/R8-S3 The payload sends captions and answers as typed and omits empty ones
- **GIVEN** a "type" editor whose rows have files (a component test over a stubbed save), and a stored "type" item whose first picture has `otherAnswers: []`
- **WHEN** the teacher types in picture 1 the caption "  Who <b>runs</b>? $x^2$  " then Enter and "Second line" and the further answer "  Sprinted  ", gives picture 2 a caption of spaces only, clears the stored caption of picture 3, removes the only further answer of picture 4 and presses "Save"; and in the stored item changes a label and presses "Save"
- **THEN** picture 1 is sent with the `caption` and the `otherAnswers` as typed, the line break kept, and pictures 2, 3 and 4 have no `caption` or `otherAnswers` key that was blank, cleared or emptied
- **AND** the fields keep the typed text
- **AND** the stored item opens with "Saved", and its `PATCH` payload has no `otherAnswers` key on the first picture

#### Scenario: web-item-label-pictures/R8-S4 Further answers are added and removed
- **GIVEN** a "type" editor of two pictures with no further answer, UI language `en`
- **WHEN** the teacher presses "Add accepted answer" of picture 1 four times, types "sprinted" in the first input, and removes the inputs one by one with their remove buttons, the second one first
- **THEN** each added input is named "Other accepted answer n" and takes the focus, the counter reads "Other accepted answers: n of 4" from the first, at four that button is disabled, and picture 2 is unchanged
- **AND** a remove button is named "Remove answer: sprinted, picture 1", or "Remove answer: Other accepted answer n, picture 1" for a blank one, removes at once, and puts focus on the input that took its place, else the one before, else the "Add accepted answer" button of picture 1
- **AND** with the last input gone the counter is gone

#### Scenario: web-item-label-pictures/R8-S5 Blank and repeated further answers are found at Save, by exact match
- **GIVEN** a "type" editor with files, picture 1 labelled "ran" with the further answers "  ", "ran", "sprinted", "sprinted", and picture 2 labelled "ran" with "sprinted"; in a second run picture 1 labelled "ran" with "Ran", "ran " and "ran."
- **WHEN** the teacher presses "Save"
- **THEN** the first run sends nothing and shows "Enter the answer or remove it." under answer 1 of picture 1 and "This answer repeats the label or an earlier answer." under answers 2 and 4, each marked invalid, with focus on answer 1 of picture 1, no banner, and no message at picture 2
- **AND** the second run sends the request

#### Scenario: web-item-label-pictures/R8-S6 A stored type item with repeated labels can be saved
- **GIVEN** a stored "type" item whose two pictures are both labelled "ran"
- **WHEN** the teacher changes only the Title and presses "Save", and in a second run changes an alt text and presses "Save"
- **THEN** each run sends the `PATCH` with both labels "ran" and shows no message at a picture

#### Scenario: web-item-label-pictures/R8-S7 The pick and drag modes still refuse a repeated label
- **GIVEN** a "type" item stored with `extraLabels: []`, whose two pictures are both labelled "ran"
- **WHEN** the teacher switches to "Pick from a list" and presses "Save", then switches to "Put labels on pictures" and presses "Save", then switches back to "Type the label" and presses "Save"
- **THEN** the first two presses send nothing and show "This label repeats an earlier one. Each label must differ." under the label of picture 2
- **AND** the third press sends the request with both labels "ran"

#### Scenario: web-item-label-pictures/R8-S8 A mode switch warns, keeps the further answers and restores them
- **GIVEN** a stored "type" item with the further answers "sprinted" and "jogged" on picture 1, UI language `en`, and in a second run `ru`
- **WHEN** the teacher reads the Mode group, moves to "Pick from a list" with an arrow key, moves to "Put labels on pictures", and moves back to "Type the label"
- **THEN** in "type" the Mode group shows "Other accepted answers exist only in typing mode: the other modes remove them." only while an answer input exists, and the group is described by it
- **AND** after the switch the answer controls are gone, no dialog opens, and in "pick" and "drag" a note with the info icon reads "Other accepted answers were removed: only typing mode has them. Switch back to restore them.", announced politely
- **AND** back in "type" the note is gone, both answers stand in their order under picture 1, and the footer reads "Saved"
- **AND** in a further run a stored "type" item with no further answer shows no such warning; "Add accepted answer" shows it while the added blank input stands, and removing that input takes it away
- **AND** a switch to "pick" with no answer input then shows no warning and no note

#### Scenario: web-item-label-pictures/R8-S9 A Save in pick or drag sends no further answers, and what is kept after it
- **GIVEN** a "type" item with distinct labels and further answers, one of them blank, switched to "Pick from a list"
- **WHEN** the teacher presses "Save", and after it succeeded switches to "Type the label"; in a second run the teacher instead saves, changes a label, confirms "Discard changes" and switches to "Type the label"; in a third the "Discard changes" is confirmed right after the switch to "pick"
- **THEN** the blank answer blocks nothing and no picture of the `PATCH` payload has an `otherAnswers` key
- **AND** in the first run the kept answers return, the blank one too, and the item is unsaved
- **AND** in the second run no further answer returns, and in the third the stored "type" mode and its stored answers are shown

#### Scenario: web-item-label-pictures/R8-S10 Server errors at the caption and the further answers
- **GIVEN** a "type" editor whose Save is answered 400 (mocked), in separate runs with `payload.pictures[0].caption` `TOO_LONG`, `payload.pictures[0].otherAnswers[1]` in turn `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT`, and `payload.pictures[0].otherAnswers` `TOO_LONG`; and a "pick" editor answered `payload.pictures[0].otherAnswers` `INVALID_FORMAT`
- **WHEN** the teacher presses "Save"
- **THEN** "The caption is longer than 300 characters. Shorten it." stands under the caption, and "Enter the answer or remove it.", "The answer is longer than 100 characters. Shorten it." or "This answer repeats the label or an earlier answer." under answer 2, the control marked invalid and focused, with no banner
- **AND** the list error shows "Use at most 4 other accepted answers." under the "Add accepted answer" button of picture 1 and the footer banner too
- **AND** the "pick" run marks no control and shows the footer banner

#### Scenario: web-item-label-pictures/R8-S11 "Remove picture" says when more texts go with it
- **GIVEN** a stored "type" item of three pictures, the first with a caption only, the second with a further answer only, the third with neither, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses the "Remove picture" button of each
- **THEN** the dialogs of pictures 1 and 2 read "Picture n and all its texts are removed from the editor. The item changes when you save." and the dialog of picture 3 reads the text of R1-S11
- **AND** after the teacher types a caption of spaces only in picture 3 and adds a blank answer to it, its dialog still reads the text of R1-S11
- **AND** after a switch to "pick" the dialog of picture 2, whose answer is kept and hidden, still reads "Picture 2 and all its texts are removed from the editor. The item changes when you save."

#### Scenario: web-item-label-pictures/R8-S12 Discard and "Load saved version" set captions and further answers back
- **GIVEN** a stored "type" item with captions and further answers, with a changed caption, an added answer and a removed one; in a second run the Save is answered 409 `VERSION_CONFLICT` and the server holds other captions and answers (a component test)
- **WHEN** the teacher confirms "Discard changes", and in the second run presses "Load saved version"
- **THEN** the rows show the stored, or in the second run the server's, captions and further answers, and the footer reads "Saved"

#### Scenario: web-item-label-pictures/R8-S13 The view shows each caption under its picture as plain text
- **GIVEN** the view in each of "type", "pick" and "drag" with three pictures: the first with the caption "<b>Who</b> **runs**? $x^2$" and a second line "[l](u)", the second with a caption, the third with none, in an English and in a Russian course, UI language `en` (a component test)
- **WHEN** it is shown, as "How students see it", in the lesson preview, on the student page and on its failed picture
- **THEN** each caption stands under its picture's frame and above its input, select or drop button, in the content `lang`, the first as literal text whose DOM text keeps the line break, with no `b`, `strong`, `a` or formula element, and it stays when the picture fails to load
- **AND** the third picture has no caption element and no added description
- **AND** the input, select or drop button of a captioned picture has the caption in its accessible description, on a marked input or select after the error message
- **AND** the names of the images, inputs, selects and drop buttons are as without captions (R3-S4)

#### Scenario: web-item-label-pictures/R8-S14 A caption edit keeps what was tried in the preview
- **GIVEN** the preview in each of the three modes with texts typed, labels picked or labels placed
- **WHEN** the teacher edits a caption
- **THEN** the typed texts, the picks and the placements stay, and the preview shows the new caption

#### Scenario: web-item-label-pictures/R8-S15 The projection carries captions and never further answers
- **GIVEN** `project` (a unit test) with a "type" and a "pick" payload whose pictures have captions (one of two lines, one of spaces only) and `otherAnswers` ["sprinted", "мчался"]
- **WHEN** it is called
- **THEN** each picture has its non-blank caption as stored, the blank one none
- **AND** no key `otherAnswers` and neither "sprinted" nor "мчался" is anywhere in the result, the label list included

#### Scenario: web-item-label-pictures/R8-S16 A wrong row lists every accepted answer
- **GIVEN** the `AnswerResult` of a "type" item of four captioned pictures with `marks` ["wrong", "wrong", "wrong", "correct"] and `acceptedAnswers` [["ran"], ["ran", "sprinted"], ["ran", "sprinted", "jogged"], ["sat", "sits"]], UI language `en` in every run, content language `en`, in a second run content language `ru`, and in a third `lang` `''` (the teacher's results)
- **WHEN** it is shown, on the lesson page and on the teacher's results page
- **THEN** rows 1 to 3 read "Right answer: ran", "Right answer: ran or sprinted" and "Right answer: ran, sprinted, or jogged" (in the second run the list is joined as `Intl.ListFormat` of `ru` joins a disjunction, «ran, sprinted или jogged», and in the third as in the UI language), the label first and the others in stored order
- **AND** row 4 has no right-answer line, and no row shows a caption
- **AND** in a further run whose further answers are `<b>x</b>`, `$$a$$` and `[l](u)`, the result line shows them through `PlainText` as literal text in the content `lang`, the editor of that item shows each as typed in its input, with the content `lang`, and in the name of its remove button, and none of these has a `b`, `a` or formula element; a further answer stands nowhere else (R8-S15)

#### Scenario: web-item-label-pictures/R8-S17 A further answer is correct for the student, against the real backend
- **GIVEN** a teacher's "type" item with two uploaded pictures labelled "ran" and "sat" and a student of the course (Playwright)
- **WHEN** the teacher adds the caption "What did she do?" to picture 1 and the further answer "sprinted", presses "Save", and the student opens the lesson, types "sprinted" and "sat" and presses "Check"
- **THEN** the student sees "What did she do?" under picture 1 and the result is "Correct"

#### Scenario: web-item-label-pictures/R8-S18 Kept further answers and extra labels together
- **GIVEN** a stored "type" item with distinct labels, further answers on picture 1 and no extra label, UI language `en`
- **WHEN** the teacher switches to "Pick from a list", adds the extra label "a ferry", switches back to "Type the label", switches to "Pick from a list" again and presses "Save"; and in a second run, back in "Type the label" with the kept extra label, changes a label and presses "Save"
- **THEN** in "pick" the Mode group shows the note that the other accepted answers were removed, joined by "The typing mode removes the extra labels." once the extra label is added, and is described by that warning
- **AND** back in "type" both further answers stand again under their warning, their note is gone, the note that the extra labels were removed shows and the footer reads "Saved"
- **AND** after each switch the polite status reads only the note that appears with it
- **AND** the "pick" `PATCH` payload has `extraLabels` ["a ferry"] and no `otherAnswers` key, and that of the second run has the `otherAnswers` and no `extraLabels` key

### Requirement: R9 Captions and further answers work in Russian, on phones and by keyboard
The caption and further-answer controls, the captions in the view and the answer lists SHALL work in `en` and `ru`, fit 360 CSS px without horizontal scroll, long texts included, and work by keyboard, with a visible focus ring, shared control sizes and an accessible name for each control.

#### Scenario: web-item-label-pictures/R9-S1 The new strings in Russian
- **GIVEN** the UI language `ru` and a "type" item of three pictures in an English course, the first with a caption and one further answer
- **WHEN** the teacher opens it, adds an answer to picture 2, presses "Save" with it blank, switches to "Pick from a list" and back, and presses "Remove picture 1"
- **THEN** the texts are «Текст под картинкой (необязательно)», «Ученики видят его под картинкой.», «Добавить допустимый ответ» (named «Добавить допустимый ответ: картинка 2»), «Другие допустимые ответы: 1 из 4», «Другой допустимый ответ 1», «Удалить ответ», «Введите ответ или удалите строку.», «Другие допустимые ответы есть только в режиме ввода: в остальных режимах они удаляются.», «Другие допустимые ответы убраны: они есть только в режиме ввода. Вернитесь к нему, чтобы восстановить их.» and «Картинка 1 и все её тексты удаляются из редактора. Задание изменится, когда вы сохраните.»
- **AND** the answers and captions typed by the teacher keep the content `lang` "en"

#### Scenario: web-item-label-pictures/R9-S2 The editor fits 360 px
- **GIVEN** a "type" item whose first picture has four further answers of 100 letters, one with no space, and a caption of 300 characters with line breaks, at 360 CSS px, UI language `en`, and in a second run `ru` (`phone-chrome` and `phone-safari`)
- **WHEN** the editor is shown, and "Save" is pressed with a repeated answer in picture 2
- **THEN** the fields stand under the thumbnail, the add button, counter, warning and messages wrap, each remove button stands beside its input without touching it, and the page has no horizontal scroll

#### Scenario: web-item-label-pictures/R9-S3 Captions and answer lists fit 360 px
- **GIVEN** items of 12 pictures in "type", "pick" and "drag" with captions of 300 characters, one an unbroken word, and one of two short lines, and a "type" result with wrong rows listing five accepted answers of 100 letters, at 360 CSS px, UI language `en`, and in a second run `ru` (`phone-chrome` and `phone-safari`, against the real backend)
- **WHEN** the student opens the lesson and reads the result
- **THEN** the captions and the right-answer lines wrap anywhere and are not clipped or truncated, the pictures stand in one column, and the page has no horizontal scroll
- **AND** the two lines of the caption of two lines stand one under the other

#### Scenario: web-item-label-pictures/R9-S4 The new controls by keyboard
- **GIVEN** a "type" editor with a picture of two further answers
- **WHEN** the teacher uses only Tab, Shift+Tab, Enter and Space: walks the row, adds an answer, removes it
- **THEN** the Tab order is "Up", "Down", "Remove picture", "Label", each answer input with its remove button, "Add accepted answer", "Caption (optional)", "Alt text (optional)" and the upload area, skipping disabled buttons
- **AND** each control shows the focus ring, each remove button and "Add accepted answer" is named as R8-S1 and R8-S4 say, focus is never on `<body>`, and the answer inputs, "Add accepted answer" and the remove buttons have the target size of the shared controls (the control height, and the row action size)
