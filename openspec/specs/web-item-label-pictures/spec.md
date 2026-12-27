# web-item-label-pictures Specification

## Purpose

The Picture labels item (type `label-pictures`) in the web client: the teacher's editor of picture rows
with their labels and alt texts, the answer mode, the extra labels, the uploads and the errors at its
fields, and the interactive view in the type, pick and drag modes, where the student gives each picture
its label.

## Requirements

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
- **THEN** no create request is sent (the only requests are the limits requests of the upload controls), and below "Title (optional)" the pane shows the group "Mode" with "Type the label" checked, then the group "Pictures" («Картинки») with the hint "Add 2 to 12 pictures. Each label must differ.", the rows "Picture 1" and "Picture 2" («Картинка 1», «Картинка 2»), "Add picture" and the counter "Pictures: 2 of 12"
- **AND** each row has "Up", "Down" and "Remove picture" (both "Remove picture", "Up" of the first and "Down" of the last are disabled), an empty frame with the picture icon, the empty fields "Label" and "Alt text (optional)" with the hint "Read by screen readers. Do not name the label.", both with the content `lang`, and then the upload control for images labelled "Picture file" («Файл картинки»), in this order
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

The Editor SHALL offer the modes type, pick and drag, with up to 5 extra labels in the last two; the type mode drops them and says so. A running upload disables Save. On Save the client SHALL check files, unfinished replacements and blank or repeated labels, sending nothing on a failure. A blank alt and empty `extraLabels` are omitted. Server errors show at their control, else in the banner. A file message goes on a new file or "Keep the current picture"; others on the next Save.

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
- **THEN** it returns `mode`, `pictures` of exactly `url` `/api/media/<mediaId>` and a non-blank `alt`, for the pictures with a file in stored order, and in "pick" and "drag" `labels`: all non-blank labels and extra labels in an order that depends only on the texts and is not the stored one (rotated when the shuffle equals it)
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

### Requirement: R4 The drag mode view: select a label, then a picture

In drag mode the view SHALL show the labels as buttons in a list "Labels" and one button under each picture. A press selects a label, a press on a picture's button puts it there; a label is used once. Pressing a filled button returns its label and keeps a selected one. "Start again" returns all. Every action works by click, tap, Enter and Space, is announced, and leaves focus on a named control.

#### Scenario: web-item-label-pictures/R4-S1 The starting view
- **GIVEN** a saved "drag" item with three pictures and one extra label in a Russian course, UI language `en`, and in a second run `ru`
- **WHEN** the view is shown
- **THEN** it shows the hint "Select a label, then a picture. Select a placed label to take it back.", the list "Labels" («Подписи») of four native buttons with the content `lang`, under each picture a disabled button "Put here" named "Put here: picture n" («Положить сюда: картинка n»), and a disabled quiet button "Start again" («Начать заново»)
- **AND** in the `en` run the hint, "Labels", "Put here", "Start again", the image name "Picture n" and the status region are under `lang="en"`, and the label texts under `lang="ru"`

#### Scenario: web-item-label-pictures/R4-S2 Selecting, moving and dropping a selection
- **GIVEN** the view of R4-S1
- **WHEN** the student presses a label, another label, and that one again
- **THEN** the pressed label has `aria-pressed="true"` and only it; every "Put here" is enabled while one is selected and disabled after the last press
- **AND** the status says "“<label>” selected. Select a picture." and then "“<label>” is no longer selected." (Russian as design.md "Copy")

#### Scenario: web-item-label-pictures/R4-S3 Putting a label on a picture
- **GIVEN** the view of R4-S1 with a label selected
- **WHEN** the student presses "Put here: picture 2", and then places a label on every other picture
- **THEN** the label leaves the list, the button of picture 2 reads the label and is named "<label>, picture 2", nothing is selected, and the status says "“<label>” put on picture 2."
- **AND** focus is on the label that took its place in the list, else the one before, else on the filled button
- **AND** the status of the placement that fills the last empty picture also says "Every picture has a label."

#### Scenario: web-item-label-pictures/R4-S4 Taking a label back
- **GIVEN** a label placed on picture 1
- **WHEN** the student presses its button with nothing selected; in a second run with another label selected, and then presses the button again
- **THEN** the label returns to the list, the status says "“<label>” taken back from picture 1.", and focus is on the returned label
- **AND** in the second run the other label stays selected, focus stays on the button of picture 1, now "Put here", and the second press puts the selected label there

#### Scenario: web-item-label-pictures/R4-S5 All labels placed, and "Start again"
- **GIVEN** a "drag" item without extra labels
- **WHEN** every label is placed, and then "Start again" is pressed
- **THEN** with the list empty it reads "All labels are placed." («Все подписи расставлены.»)
- **AND** "Start again" returns every label, clears the selection, focuses the first label of the list, says "Started again. No labels placed." and is disabled again

#### Scenario: web-item-label-pictures/R4-S6 Equal labels in the preview stay apart
- **GIVEN** a preview of unsaved changes in which two labels are "cat"
- **WHEN** one of them is selected and placed
- **THEN** only that one is pressed and leaves the list, and the other can be placed on another picture

#### Scenario: web-item-label-pictures/R4-S7 Keyboard, focus and announcements
- **GIVEN** the view of R4-S1
- **WHEN** a label is selected, placed, taken back and "Start again" is used with Tab, Enter and Space only, and the same by pointer
- **THEN** each action works, the Tab order is the list, the picture buttons in stored order and "Start again", and focus is never on `<body>`
- **AND** one polite status, present before its first text, says each action, also when the same text repeats
- **AND** after a pointer press the focus move does not scroll the page

#### Scenario: web-item-label-pictures/R4-S8 The drag view fits 360 px, against the real backend
- **GIVEN** a "drag" item with 100-character labels and an unbroken word, at 360 CSS px, UI language `en`, and in a second run `ru` (`phone-chrome` and `phone-safari`)
- **WHEN** a long label is selected by tap and placed
- **THEN** the labels and the picture buttons wrap, nothing is truncated, and the page has no horizontal scroll

### Requirement: R5 The student labels pictures in the type and pick modes and sends the answer

On the student page the `View` of `label-pictures` in the type and pick modes SHALL be controlled by the answer frame (`answer`, `onAnswer`, `disabled`, `errors`) over `(string | null)[]`: per picture the typed text or the chosen label, `null` if none. "Check" sends `{answer: value}` once every picture is labelled, a text of at most 100 UTF-16 units; else each other picture is marked and the first takes focus, with no request. A 400 at `answer[i]` shows at picture `i`.

#### Scenario: web-item-label-pictures/R5-S1 The controlled View shows the answer by text and reports one array
- **GIVEN** the `View` of a "pick" item of three pictures labelled "cat", "dog" and "Fox" with the extra label "bird" (the pool order "dog", "bird", "Fox", "cat") with `answer` `["cat", null, "Fox"]`, `onAnswer`, `disabled` false and `errors` `{}`, UI language `en`, in a second run `ru`, and a "type" item of the same pictures with `answer` `["cat", null, "  fox"]` (a component test)
- **WHEN** it is shown, and the student chooses "dog" for picture 2, then "Choose" for picture 1; in the "type" run types "x" into picture 2 and then empties the box of picture 1
- **THEN** the selects show "cat", "Choose" and "Fox" from `answer` alone, the inputs show "cat", nothing and "  fox" as stored (not trimmed), and the View keeps no copy of its own: with `answer` static a choice calls `onAnswer` with `["cat", "dog", "Fox"]`, a pick of "Choose" with `[null, null, "Fox"]`, a typed "x" with `["cat", "x", "  fox"]` and an emptied box with `[null, null, "  fox"]` (one array of one entry per picture in the stored picture order, the chosen label's text and never an index, `null` for an empty box or "Choose"), and the View keeps showing `answer` until the parent changes it
- **AND** the stored `answer` of this run already fits, so the View makes no `onAnswer` call when it mounts
- **AND** `answer` missing, `[]` or `["cat"]` shows the pictures it does not cover as unlabelled, `["cat", null, "Fox", "x"]` ignores the extra entry, and in the pick run a text that is not equal to a pool label ("zebra", "CAT") or not a string leaves that picture at "Choose" (the "type" run keeps any string); the View reports the fitted array of one entry per picture (`null` where nothing is labelled) through `onAnswer` when it mounts, when the picture count changes and (pick) when the pool's set of texts changes, only when `answer` does not already fit, so a first Check never posts `{answer: undefined}` or a longer array
- **AND** in the pick run a rerender with the same `answer` `["cat", "dog", "Fox"]` and the pool changed by a "Reload" ("dog" renamed "pup") shows picture 2 at "Choose" and reports `["cat", null, "Fox"]` once, so the stored value and the display agree (as R6-S1 says for the drag mode); a rerender with a reordered pool of the same texts reports nothing
- **AND** in the type and pick runs a re-read that removes the picture whose input or select has focus (the picture count shrinks from three to two while picture 3 has focus) moves focus to the input or select of the last remaining picture, and every other control stays enabled and keeps focus, so focus is never `<body>`; while the frame has the View disabled (a `PUT` runs) the re-read moves no focus in the View, and the frame's restore applies after the request, falling back to "Check" when that input or select is gone
- **AND** without `onAnswer` the View keeps its own state as R3-S2 and R3-S3 say, whatever the other props, and a change never calls a request

#### Scenario: web-item-label-pictures/R5-S2 Check sends one text per picture in the picture order, against the real backend
- **GIVEN** a lesson holding a "type" item and a "pick" item, both of three pictures labelled "cat", "dog" and "Fox" (the "pick" item with the extra label "bird"), a student of the course, with " CAT ", "dog" and "fox" typed in the first item and "cat", "dog" and "Fox" chosen in the second (Playwright against the real backend)
- **WHEN** the student presses "Check" under each item, and then in a second run in the "pick" item chooses "bird" for picture 3 (an edit after the right result) and presses "Check" again
- **THEN** exactly one `PUT .../items/<itemId>/answer` is sent for each press, with the body `{"answer": [" CAT ", "dog", "fox"]}` and `{"answer": ["cat", "dog", "Fox"]}` (the entry has no `answerBody`, the default is used; the text as typed and in the picture order, never an index and never the shuffled pool order), each 200 is followed by one `GET .../answers`, and the frame's result line of each is "Correct" (case and spacing do not matter in the "type" mode, answers R4 and R5), after which the item has no "Check" button (web-student-content R4-S21)
- **AND** the second run's edit brings "Check" back (web-student-content R4-S22), its answer `["cat", "dog", "bird"]` reads "Correct" again, as a right picture keeps its label on the server (answers R31), the result block carries the line "Result of your previous answer" from the edit and keeps it after the re-read, where "Check" stays too, as the chosen "bird" differs from the stored "Fox" (web-student-content R5-S6), and the page sends nothing else for another item
- **AND** before a right result Tab visits the inputs or selects in the picture order and then "Check" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15), no message, row or live region is a tab stop, and Enter in an input submits the form as "Check" does while "Check" is shown; after a right result Tab visits the inputs or selects and then "Answer again", with no "Check", and Enter sends nothing (web-student-content R4-S25)

#### Scenario: web-item-label-pictures/R5-S3 Unlabelled pictures stop the send and every one is marked
- **GIVEN** a "type" item of three pictures labelled "cat", "dog" and "Fox" with "cat" typed for picture 1, nothing for picture 2 and "  " (blanks) for picture 3, a log of every request, UI language `en`, in a second run `ru`; a "pick" item with "cat" chosen and "Choose" for pictures 2 and 3; a "pick" item whose stored answer is `["cat", "zebra", "Fox"]`; and the `check` of the entry in a unit test over a "type" item of those three pictures with `["cat", null, "  "]`, `undefined`, `[]` and `["cat", "dog", "Fox"]`, and over a "pick" item of the same pictures with the pool "dog", "bird", "Fox", "cat" and `["cat", "zebra", "Fox"]` and `["cat", "DOG", "Fox"]`
- **WHEN** the student presses "Check" from the keyboard (Tab to it, then Space; with a mouse click the border and the messages carry the state, and no focus ring is drawn)
- **THEN** no request is sent, pictures 2 and 3 (in the third run picture 2, whose "zebra" the select shows as "Choose") have `aria-invalid="true"` on their input or select, the strong danger border (`--border-width-strong`, `--color-danger-text`) and `aria-describedby` naming a message under it, "Label this picture." (Russian «Подпишите эту картинку.»), with the alert icon and no `role="alert"`; picture 1 is not marked
- **AND** focus is on the input or select of picture 2, the first unlabelled picture in document order, with its focus ring, "Check" stays enabled with its label, no banner is shown, the live regions are not written, and the typed text and the choices stay as they were
- **AND** `check` returns `REQUIRED` for the index of every `null`, missing, blank (only spaces) or, in a "pick" item, not-in-the-pool entry, and nothing for `["cat", "dog", "Fox"]`; `undefined` gives `REQUIRED` for every picture; the "pick" case-different `"DOG"` is `REQUIRED` as well (the pool texts are compared exactly), so that what the select shows and what is refused agree

#### Scenario: web-item-label-pictures/R5-S4 A change of a picture clears its mark only, and the next send checks everything again
- **GIVEN** the "type" item of R5-S3 after a failed send, pictures 2 and 3 marked, and in a second run the "pick" item of R5-S3
- **WHEN** the student types "dog" into picture 2 (in the second run chooses "dog"), then presses "Check" with picture 3 still blank
- **THEN** after the first keystroke (the first choice) picture 2 has no `aria-invalid`, no `aria-describedby`, no strong border and no message, picture 3 stays marked with its message, focus stays on the box (select) that was changed, and no request is sent by the typing
- **AND** the second send finds picture 3 unlabelled, sends nothing, marks it again and moves focus to it; typing "fox" and pressing "Check" sends `{"answer": ["cat", "dog", "fox"]}`; when that answer is right "Check" is gone, and an edit brings it back (web-student-content R4-S21 and R4-S22)
- **AND** a text typed and then deleted again marks the picture again at the next send, also when the check repeats the same codes: the View drops a mark when the picture's value changes, once for each new `errors` object (its identity, not its content), so a stale mark never stays on a repaired picture and a mark never comes back before the next send

#### Scenario: web-item-label-pictures/R5-S5 A typed text over 100 characters stops the send with a message that says how to fix it
- **GIVEN** a "type" item of two pictures, with a text of 101 letters in picture 1, a text of exactly 100 letters in picture 2, and in a further run a text of 50 emoji (100 UTF-16 units) and one of 51 emoji (102 units), and in a last run a text of 99 letters followed by two spaces (101 units raw), UI language `en`, in a second run `ru`, and the `check` in a unit test over the same arrays and over a text with a NUL (`"a\u0000b"`) and one with a lone surrogate (`"a\ud800"`), each of 3 units
- **WHEN** the student presses "Check"
- **THEN** no request is sent, only picture 1 is marked with "The label is longer than 100 characters. Shorten it." (Russian «Подпись длиннее 100 символов. Сократите её.», with a no-break space before «символов»), and focus is on its input
- **AND** `check` returns `TOO_LONG` for a text over 100 UTF-16 units counted raw (`String.prototype.length`, trailing spaces included, as the backend counts), so the 100-letter text and the 50 emoji pass and the 101-letter, the 51-emoji and the spaced text are refused; the input has no `maxLength`, so a longer paste is kept and marked, not cut
- **AND** `check` returns nothing for the NUL text and for the lone-surrogate text (the client does not refuse them; the unit test proves this half), and the backend's 400 `INVALID_FORMAT` at `answer[i]` that marks their picture is covered by the stubbed 400 of R5-S6 only (no real-backend run); a blank text is `REQUIRED`, never `TOO_LONG`

#### Scenario: web-item-label-pictures/R5-S6 A 400 at a picture is shown at that picture, a 400 at the answer is the changed item
- **GIVEN** a "type" item of three pictures with all three labelled and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[2]", "code": "INVALID_TYPE"}]` (a component test; Playwright with `page.route` over the real page), in a second run `[{"field": "answer[1]", "code": "TOO_LONG"}]`, in a third `[{"field": "answer", "code": "TOO_SHORT"}]` after the teacher added a picture, in a fourth `[{"field": "answer", "code": "TOO_LONG"}, {"field": "answer[0]", "code": "INVALID_FORMAT"}]` after the teacher removed one, and in a fifth `[{"field": "answer[1]", "code": "NO_SUCH_CODE"}]`; the same first run for a "pick" item
- **WHEN** the student sends
- **THEN** in the first run pictures 1 and 3 are marked as R5-S3 says, each with "This label is not valid. Reload the lesson and label this picture again." (Russian «Эта подпись недопустима. Загрузите урок заново и снова подпишите картинку.») under it, focus is on the input or select of picture 1, and the texts and choices stay
- **AND** the second run shows the TOO_LONG text of R5-S5 under picture 2, and the fifth run shows the not-valid text of the first run, never the raw key
- **AND** the third and the fourth runs show the danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no picture marked (web-student-content R4-S11 and R4-S16: a code at `answer` wins over the codes at `answer[i]`), focus stays on "Check", and the texts stay
- **AND** the marks and messages are cleared when the next send starts, and an `answer[i]` at or past the picture count marks nothing (web-student-content R4-S17)

#### Scenario: web-item-label-pictures/R5-S7 While busy or held the controls are disabled and focus comes back
- **GIVEN** a "type" and a "pick" item with every picture labelled (so `check` lets the `PUT` go), the `PUT` held, in a second run the `PUT` answered and the re-read `GET .../answers` held, each of these two once with a wrong result and once with a right result (a stub), and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Check", and in the "type" run presses Enter in the input of picture 2 instead; a second submit of the form is dispatched in code while the first is in flight
- **THEN** every input and select is natively disabled with `--opacity-disabled` and `cursor: not-allowed`, each keeps its text or choice, "Check" reads "Checking…" (Russian «Проверка…», `studentLesson.checking`, web-student-content R4-S5) with its width kept, and one `PUT` only is sent; the View moves no focus itself
- **AND** after the request (the re-read in the second run) the controls are enabled again with the same texts, and focus is back as web-student-content R4-S26 says (the frame restores it once the control is enabled): in the wrong-result run on the control that had focus at the send (the input of picture 2 after the Enter in it), else on "Check"; in the right-result run, where "Check" is gone, on the result line when focus was on the button, and on the input of picture 2 after the Enter in it; never `<body>`; the third run shows every input, select and "Check" natively disabled and a press sends nothing
- **AND** a text typed or a label chosen while the item shows its result is enabled and editable (R7-S8)

#### Scenario: web-item-label-pictures/R5-S8 A missing item, a locked answer, a too large body and any other failure are the frame's banners
- **GIVEN** a "type" item with every picture labelled and a `PUT` answering 404 (the re-read of the lesson answering 404 in the first run and 200 in the second), in a third run 409 `HOMEWORK_LOCKED`, in a fourth 413 `FILE_TOO_LARGE`, in a fifth 500 and in a sixth a network failure
- **WHEN** the student sends
- **THEN** each outcome is the one web-student-content R4-S12 and R4-S13 give (the not-available state; in the third run the locked state of web-student-content R8; then the banners "The answer could not be sent. Try again." and "The answer is too large to send. Shorten it and send again."), with focus as they say
- **AND** the texts stay in the inputs, no picture is marked, and the banner clears when the next send starts
- **AND** a corrupt item with no picture (the content `{"mode": "type", "pictures": []}`; only a corrupt payload reaches it) shows the form with "Check", `check` returns nothing and never throws, and "Check" sends `{"answer": []}`; the frame's flow applies to whatever the response is

#### Scenario: web-item-label-pictures/R5-S9 The messages and Check fit a phone in English and Russian
- **GIVEN** a "type" item (a text of 101 letters in the first box, the others empty) and a "pick" item (nothing chosen) of 12 pictures with labels of 100 letters (one with no space) among them, at 360 CSS px, in a second run 320, UI language `en` and in further runs `ru` (`phone-chrome` and `phone-safari`, against the real backend)
- **WHEN** the student presses "Check"
- **THEN** the messages stand under their pictures, wrap (`overflow-wrap: anywhere`) and none is clipped, the pictures stand in one column, and the page has no horizontal scroll
- **AND** focus is on the first marked input or select, not hidden by the tab bar (WCAG 2.4.11) and its ring not clipped by the message below it, and "Check" is full width and not hidden when focused

#### Scenario: web-item-label-pictures/R5-S10 Enter on a closed select does not send
- **GIVEN** a "pick" item of three pictures with every picture labelled and no stored answer (so "Check" would send), on the student lesson page (a component test)
- **WHEN** the student presses Enter on each closed select in turn, then presses Enter on "Check", and then activates "Check" by a click
- **THEN** Enter on a select has no default action (its `keypress` is prevented, its `keydown` is not), so the form is not submitted: no `PUT` is sent by it, no picture is marked and each choice stays
- **AND** the `keypress` of Enter on "Check" is not prevented, and the click on "Check" sends one `PUT` with the three chosen labels

### Requirement: R6 The student places labels in the drag mode and sends the answer

In the drag mode the `View` SHALL be controlled the same way: a picture's value is the text of the label placed on it, found by text in the pool, so the pool's order never matters. Placing, taking back and "Start again" report the new array; the frame's `disabled` disables every control natively. "Check" refuses unplaced pictures, marks the cell group of each and focuses the first; a 400 at `answer[i]` marks picture `i`'s group.

#### Scenario: web-item-label-pictures/R6-S1 The stored answer places its labels by text, in any pool order
- **GIVEN** the `View` of a "drag" item of three pictures labelled "cat", "dog" and "Fox" with the extra label "bird", with `answer` `["cat", null, "Fox"]`, `onAnswer`, `disabled` false, `errors` `{}` and the pool order "dog", "bird", "Fox", "cat"; in a second run the same `answer` with the pool order "cat", "Fox", "bird", "dog" (a component test), UI language `en`, in a third run `ru`
- **WHEN** it is shown
- **THEN** "cat" stands on picture 1 and "Fox" on picture 3 (the buttons "cat, picture 1" and "Fox, picture 3"), picture 2 shows "Put here: picture 2", the list "Labels" holds "dog" and "bird" in the pool order of that run, nothing is selected, "Start again" is enabled, the status says nothing, and the second run shows the same placements with the list in its own order
- **AND** the stored `answer` fits, so the View makes no `onAnswer` call when it mounts; with `["cat", "cat", "dog"]` the second "cat" stays unplaced (the pool holds one) and picture 2 is empty, with `["CAT", "zebra", null]` every picture is empty (the texts are compared exactly), with `answer` missing, `[]` or `["cat"]` the pictures it does not cover are empty, and `["cat", null, "Fox", "x"]` ignores the extra entry
- **AND** when the fitted array differs from `answer` the View reports it through `onAnswer` when it mounts, when the picture count changes and when the set of pool texts changes, and never otherwise; pool texts that repeat (only a corrupt item) are consumed one for each picture in the picture order, the first unused one first
- **AND** without `onAnswer` the View behaves as R4 says, whatever the other props

#### Scenario: web-item-label-pictures/R6-S2 Placing, taking back and "Start again" report the whole array
- **GIVEN** the "drag" item of R6-S1 with `answer` `["cat", null, null]`, and a parent that passes back what `onAnswer` reports (a component test)
- **WHEN** the student selects "Fox" and presses "Put here: picture 3"; presses "cat, picture 1" with nothing selected; selects "dog" and presses "Fox, picture 3" (taking "Fox" back while "dog" stays selected, R4-S4); presses "Put here: picture 2"; and presses "Start again"
- **THEN** the calls are, in this order, `["cat", null, "Fox"]`, `[null, null, "Fox"]`, `[null, null, null]`, `[null, "dog", null]` and `[null, null, null]`, each an array of one entry per picture in the picture order, the label's text and never an index
- **AND** a press never reports twice, a selection alone reports nothing, and the status says each action as R4-S3 to R4-S5 say, in `en` and in `ru`
- **AND** the labels of equal pool texts of a preview (R4-S6) are not reachable on the student page, whose pool has none

#### Scenario: web-item-label-pictures/R6-S3 Unplaced pictures stop the send and each cell group is marked
- **GIVEN** a "drag" item of three pictures with "cat" on picture 1 and pictures 2 and 3 empty, nothing selected, in a second run "dog" selected, the pool "dog", "bird", "Fox", "cat" (labels "cat", "dog", "Fox" and the extra "bird"), a log of every request, UI language `en`, in a third run `ru`, and the `check` of the entry in a unit test over a "drag" item of those pictures and that pool with `["cat", null, null]`, `undefined`, `["cat", "dog", "Fox"]` and `["cat", "zebra", "Fox"]`
- **WHEN** the student presses "Check" from the keyboard
- **THEN** no request is sent; the cell group of picture 2 and that of picture 3, each a `div` with `role="group"` and `tabindex="-1"` around the button inside the cell's `li`, named "Label for picture n", have `aria-invalid="true"`, the strong danger border on their button and `aria-describedby` naming the message "Label this picture." under it; picture 1's group has the same role, name and `tabindex="-1"` (always, marked or not) and no `aria-invalid` and no `aria-describedby`; the list still has one `listitem` per picture (the `li`s keep their role); "Put here: picture 2" and "Put here: picture 3" stay natively disabled when nothing is selected (enabled in the second run) and keep `--opacity-disabled`, and the message stays at full opacity
- **AND** focus is on the group of picture 2 with its focus ring (not clipped by the cell), "Check" stays enabled, no banner is shown, the status is not written, and the placements and the selection stay
- **AND** the groups are never tab stops; Tab from the focused group goes to the next enabled control after it in the document order of this GIVEN (the focus table's general rule: a later "Put here" when enabled, a later placed button, else "Start again" when enabled, else "Check"; in this GIVEN "Start again" in the first run, because "Put here" is disabled with nothing selected and "Start again" is enabled with "cat" placed, and "Put here: picture 2" in the second run), and Shift+Tab to the previous enabled one ("cat, picture 1", the placed button of the earlier picture, in this GIVEN), so the student can select a label with the keyboard alone and place it
- **AND** `check` returns `REQUIRED` for each `null`, missing or not-in-the-pool entry and nothing for `["cat", "dog", "Fox"]`; `undefined` gives `REQUIRED` for every picture

#### Scenario: web-item-label-pictures/R6-S4 A mark leaves when its picture is placed or taken back, and a 400 marks the picture
- **GIVEN** the item of R6-S3 after a failed send with groups 2 and 3 marked, and a second item with every picture placed and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[1]", "code": "INVALID_FORMAT"}]`, in a third run `[{"field": "answer", "code": "TOO_SHORT"}]` and in a fourth `[{"field": "answer[7]", "code": "INVALID_FORMAT"}]`
- **WHEN** in the first run the student selects "dog", presses "Put here: picture 2", then presses "Check" with picture 3 still empty; in the second run the student sends, then presses the button of the marked picture to take its label back
- **THEN** after the placement picture 2 has no `aria-invalid`, no `aria-describedby`, no strong border and no message, while picture 3 stays marked, and no request is sent by the placement; the second send marks picture 3 again, sends nothing and moves focus to its group
- **AND** in the second run picture 2 is marked as R6-S3 says, with "This label is not valid. Reload the lesson and label this picture again." and focus on its group; taking its label back changes its value, so its mark goes, and the next send marks the now empty picture as unlabelled; "Start again" removes the marks of the pictures it empties and keeps those of pictures that were already empty
- **AND** the third run shows the danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no group marked, and the fourth marks nothing (an index at or past the count); the marks clear when the next send starts, and a mark is dropped once for each new `errors` object, so it never comes back before the next send

#### Scenario: web-item-label-pictures/R6-S5 While busy or held the drag controls are disabled and keep their state
- **GIVEN** a "drag" item of three pictures with "cat" on picture 1, "dog" on picture 2, "bird" on picture 3 (every picture placed, so `check` lets the `PUT` go) and "Fox" selected in the list, the `PUT` held once with a wrong result and once with a right result (a stub), and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Check" (the form is submitted), and a second submit of the form is dispatched in code while the first is in flight
- **THEN** every label of the list, every "Put here" and placed button and "Start again" is natively disabled with `--opacity-disabled` and `cursor: not-allowed` and no hover change; "Fox" keeps `aria-pressed="true"` (dimmed, its accent fill kept), the placed "cat" stays on picture 1, no key handler exists, the status is not written, and one `PUT` only is sent
- **AND** after the request the controls are enabled again with the same placements and the same selection, and focus is back as web-student-content R4-S26 says: in the wrong-result run on "Check" (the control that had focus at the send), in the right-result run, where "Check" is gone, on the result line (the frame restores it; the only control of the View that submits is "Check", because every View button is `type="button"`), never `<body>`
- **AND** the third run shows every control and "Check" natively disabled, and a press sends nothing

#### Scenario: web-item-label-pictures/R6-S6 Every focus move of the drag mode is named, one case at a time
- **GIVEN** the "drag" item of R6-S1 with `answer` `[null, null, null]`, then each case below set up on its own (a component test, and the keyboard path of R6-S7 in Playwright)
- **WHEN** the student acts as each case says
- **THEN** selecting "dog" leaves focus on "dog"; pressing "dog" again (dropping the selection) leaves focus on "dog" with no label selected and every "Put here" disabled; pressing "bird" while "dog" is selected leaves focus on "bird" (the selection moves)
- **AND** pressing "Put here: picture 1" with "dog" selected moves focus to the label that took the place of "dog" in the list, else the one before, else the filled button of picture 1, which exists because this very press filled it (R4-S3), and the mark of picture 1, if any, leaves without a focus move
- **AND** pressing the placed "dog, picture 1" with nothing selected moves focus to the returned "dog" (R4-S4); with "bird" selected it leaves focus on picture 1's button, now "Put here: picture 1", "bird" staying selected
- **AND** a new list of labels or a new picture count arriving (a page re-read) moves focus only when the control that had it has disappeared or is disabled afterwards, and then to the first label of the list (else to the cell group of that control's picture when that picture still exists, else to the cell group of the first picture; a cell group is `tabindex="-1"` always, marked or not, so the move works and focus is never `<body>`): the focused "Put here: picture 2" that the cleared selection disables; the focused placed button "dog, picture 2" whose label "dog" left the new pool, which is now a disabled "Put here: picture 2" with nothing selected; a focused label of the list whose text left the pool, which disappears; the focused "Start again" that is disabled because the re-read leaves nothing placed; and any control of a picture that the re-read removes; a control that stays and stays enabled keeps focus, and nothing else moves; while the frame has the View disabled (a `PUT` runs) the re-read moves no focus in the View, and the frame's restore applies after the request, falling back to "Check" when the control that had focus at the send is gone
- **AND** "Start again" moves focus to the first label of the list and is disabled afterwards (R4-S5); a failed "Check" moves focus to the group of the first marked picture (R6-S3); the frame's disabling during a `PUT` moves nothing in the View, and after it the frame restores focus to "Check" (R6-S5); "Answer again" remounts the View, and the frame's rule gives focus (R7-S9); after a right result the focused "Check" may be gone, and web-student-content R4-S26 says where focus goes
- **AND** in none of these cases is focus on `<body>`, and after a pointer press the focus move does not scroll the page

#### Scenario: web-item-label-pictures/R6-S7 A drag answer is sent and read back, against the real backend
- **GIVEN** a lesson with a "drag" item of three pictures labelled "cat", "dog" and "Fox" and the extra label "bird", a student of the course, UI language `en` (Playwright, `desktop-chromium`)
- **WHEN** the student places "cat", "dog" and "Fox" on their pictures by keyboard, presses "Check", reloads the page, and reloads it once more; in a second run, after a reload with the right result stored, the student takes "Fox" back and then places it again
- **THEN** exactly one `PUT` is sent with the body `{"answer": ["cat", "dog", "Fox"]}` in the picture order, the result line is "Correct" with no "Check" button, and after each reload the same three labels stand on the same pictures and "bird" is the only label in the list (the backend reshuffles the pool on every read, so the order of the list may differ between the visits, and the placements do not)
- **AND** in the second run taking "Fox" back brings "Check" back, placing it again hides "Check" with no request and the previous-answer line goes (web-student-content R4-S22 and R5-S6); after such an edit, taking "dog" and "Fox" back and pressing "Check" with only "cat" placed marks pictures 2 and 3, sends nothing and focuses the group of picture 2, and placing the wrong label "bird" on picture 3 and pressing "Check" reads "Correct", as a right picture keeps its label on the server (answers R31); after the re-read "bird" still stands on picture 3 and the previous-answer line and "Check" stay, as it differs from the stored "Fox"

#### Scenario: web-item-label-pictures/R6-S8 The drag mode and its marks fit a phone in English and Russian
- **GIVEN** a "drag" item of 12 pictures with labels of 100 letters (one with no space), nothing placed, at 360 CSS px, in a second run 320, UI language `en` and in further runs `ru` (`phone-chrome` and `phone-safari`, against the real backend)
- **WHEN** the student presses "Check", then selects a long label by tap and places it on the first marked picture
- **THEN** the labels, the placed and the "Put here" buttons and the messages wrap, nothing is truncated or clipped, the marked cells keep their ring and border inside the page, and the page has no horizontal scroll
- **AND** the placed label's mark has gone, the focus is where R6-S6 says, and "Check" is full width and not hidden when focused

### Requirement: R7 A stored answer is shown in the view and its result is shown by rows

After a send and after a reload the item SHALL show its stored labels in the `View`, found by text in the pool whatever its order, and under "Check" its result: the item result once, then `AnswerResult`, one row per picture with the mark, "Picture n", a thumbnail, "Your label: <text>" ("No label" if none) and "Right answer: <label>" for a wrong one. It renders nothing when `answer`, `marks` or `acceptedAnswers` do not line up. A changed item shows no rows (web-student-content R5).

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
