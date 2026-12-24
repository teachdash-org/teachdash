## MODIFIED Requirements

### Requirement: R1 The teacher adds an Image item, uploads its image and edits the caption and the alt text

The client SHALL register the type `image` (sixteenth entry, group "Material"; a draft whose pick focuses the Editor's first control, web-content-items R15-S9). The Editor SHALL show the upload control first (pick, drop, page-wide paste), then the uploaded image, "Caption (optional)" and "Alt text (optional)", and send `{mediaId, caption?, alt?}` with a blank caption or alt left out. "Replace image" uploads a new file and swaps the id; a running upload disables Save.

#### Scenario: web-item-image/R1-S1 The registry entry of the type
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entry of `image` is read, `initialPayload` is called with "en" and "ru" and `draftPayload` is called twice
- **THEN** it is the sixteenth entry (index 15, appended last), its names are the keys `items.types.image.short`, `.full` and `.description` ("Image", "Image", "A picture with a caption."; «Картинка», «Изображение», «Картинка с подписью.») and its icon is `tImage`
- **AND** `initialPayload` returns `null`, each call of `draftPayload` returns a new object with no `mediaId`, `draftFocus` is `'editor'`, and the entry has no `answerBody`, no `check` and no `AnswerResult`
- **AND** the picker lists it in the group "Material" after "Theory" and before "Video", and it is not the last entry of the picker ("Voice recording" is)

#### Scenario: web-item-image/R1-S2 A pick opens a draft with the upload control first and focus on "Choose file"
- **GIVEN** the lesson page of a course with the content language `en`, a part with no item and the picker open, UI language `en`, and in a second run `ru`
- **WHEN** the teacher activates "Image" («Изображение»)
- **THEN** no create request is sent (the only request is the limits request of the upload control), and below "Title (optional)" the pane shows, in this order, the upload control for images in a group named "Image file" («Файл изображения») with "Choose file", its hint and its formats line (web-media R1), the empty textarea "Caption (optional)" («Подпись (необязательно)»), the empty textarea "Alt text (optional)" («Альтернативный текст (необязательно)») with its hint (copy table), and then "Save", "Discard" and the note "Not saved yet"
- **AND** no image block and no placeholder frame is shown before a file exists, and under "How students see it" stands the muted line of a draft (web-content-items R15-S2)
- **AND** focus is on "Choose file", the first tabbable control of the Editor, not on the Title field and not on the `tabindex="-1"` group around the upload area, and the tab order is Title, "Choose file", "Caption (optional)", "Alt text (optional)", "Save", "Discard"

#### Scenario: web-item-image/R1-S3 A pasted screenshot is uploaded at once
- **GIVEN** the draft of R1-S2 with a fake upload that holds the request (a browser test), focus on "Choose file" where it landed, and in a second run after a click on the page body
- **WHEN** a `paste` event with a clipboard holding a PNG file is dispatched, and in a further run a drop of a JPEG file on the zone
- **THEN** in each run the upload starts: the control shows the file name and the progress, "Save" is natively disabled and the note reads "Wait for the upload to finish" («Дождитесь окончания загрузки»)
- **AND** a paste of text only starts nothing and is not prevented, and a paste of an image while the teacher has focus in "Title (optional)", "Caption (optional)" or "Alt text (optional)" is not taken (web-media R1-S8)
- **AND** the real clipboard path is a live check (design.md LC1): a synthetic event proves the handler only

#### Scenario: web-item-image/R1-S4 A successful upload shows the image and moves the focus to "Replace image"
- **GIVEN** the draft of R1-S2 with a fake upload, focus on "Choose file" or inside the control, and in a second run focus on `<body>` when the upload ends, and in a third run the teacher typing in "Caption (optional)" when it ends
- **WHEN** an image is picked and the upload succeeds with the id F1
- **THEN** in the first two runs the upload control is gone, the image block shows an image with the `src` `/api/media/<F1>` and, with no alt text typed, the `alt` "Uploaded image" («Загруженное изображение»), and the quiet button "Replace image" («Заменить изображение») stands in the control's place with the focus on it
- **AND** a polite status reads "Image uploaded." («Изображение загружено.»), "Save" is enabled, and the footer note reads "Not saved yet"
- **AND** in the third run focus and the caret stay in the textarea, and the status is announced the same
- **AND** with the alt text "A red bus" typed the `alt` is that text and carries the content `lang`

#### Scenario: web-item-image/R1-S5 The first Save creates the item, against the real backend
- **GIVEN** the draft of R1-S2 over the real backend, with a PNG uploaded through the control
- **WHEN** the teacher types the caption "A red bus in London" and the alt text "A red double-decker bus", leaves the item title empty and presses "Save"; in a second run, in a Russian course, a JPEG with the caption «Ворона на ёлке» and no alt text; in a third run no caption and no alt text
- **THEN** one `POST` is sent with exactly `{"type": "image", "payload": {"mediaId": "<F1>", "caption": "A red bus in London", "alt": "A red double-decker bus"}}` and no `title` key (web-content-items R16), the answer is 201, the footer reads "Saved", `?item=` holds the new id, the image stays shown and the row reads "Image" with "A red bus in London"
- **AND** the second run's payload has exactly `mediaId` and `caption`, the caption character by character, and the row reads «Картинка» with «Ворона на ёлке»
- **AND** the third run's payload has exactly `mediaId` and the row reads "Image" alone

#### Scenario: web-item-image/R1-S6 A blank caption or alt text is left out and the typed text stays
- **GIVEN** an image draft with an uploaded file (a component test over a stubbed save), in separate runs with the caption and the alt text each "", "   ", "\n\t" and a single no-break space U+00A0
- **WHEN** the teacher presses "Save"
- **THEN** the first three payloads have exactly `mediaId`, with no `caption` and no `alt` key, no message is shown at the fields and each field keeps the typed text
- **AND** the no-break space is not blank: that payload holds `"caption": "\u00a0"` and `"alt": "\u00a0"`
- **AND** a caption " Spaced   caption <b>Hi</b> $x^2$ " and an alt text of the same shape are sent character by character, never trimmed or normalised

#### Scenario: web-item-image/R1-S7 A stored item opens with its image and no upload control
- **GIVEN** a stored image item with `{"mediaId": "<F1>", "caption": "Old caption", "alt": "Old alt"}` and `version` 1
- **WHEN** the teacher opens it
- **THEN** the image block shows the image with the `src` `/api/media/<F1>` and the `alt` "Old alt", the quiet button "Replace image" stands under no upload control, the two fields hold the stored texts, and no limits request is sent
- **AND** the footer reads "Saved": opening changes nothing, and a letter typed into the caption and saved sends one `PATCH` with `version` 1, the same `mediaId` and the new caption

#### Scenario: web-item-image/R1-S8 "Replace image" opens the control and "Keep the current image" closes it
- **GIVEN** the stored item of R1-S7, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Replace image", and then "Keep the current image" («Оставить текущее изображение»); in a further run a paste of a PNG after "Replace image"
- **THEN** after the first press the upload control (with the page-wide paste) is shown with the quiet button "Keep the current image", "Replace image" is gone, the image stays visible, and focus is on "Choose file"
- **AND** after the second the control is gone, "Replace image" is back with the focus on it, and the footer still reads "Saved"
- **AND** in the further run the paste is uploaded as in R1-S3

#### Scenario: web-item-image/R1-S9 A successful replacement swaps the id and the old file stays in the library
- **GIVEN** the stored item of R1-S7 with the control open, over a stubbed API
- **WHEN** another image is uploaded with the id F9, and "Save" is pressed
- **THEN** the control closes, the image block shows `/api/media/<F9>` and "Image uploaded." is announced, and the caption and the alt text are unchanged
- **AND** the `PATCH` payload has `mediaId` F9 and the caption and alt text as shown, and no request deletes or changes the file F1 (no request to `/api/media/<F1>` other than the image's own `GET`)

#### Scenario: web-item-image/R1-S10 A running upload holds Save, and an open replacement that gives no file changes nothing
- **GIVEN** the stored item of R1-S7 with the control open and the upload held, and in further runs the upload canceled with "Cancel" and failed with a network error
- **WHEN** the teacher presses "Save" while the upload runs, and later after the cancel or the failure, with a caption typed
- **THEN** while the upload runs "Save" is natively disabled with the disabled opacity, the note reads "Wait for the upload to finish", the press sends nothing, the fields stay editable and "Discard" stays enabled
- **AND** after the cancel or the failure "Save" is enabled, the control stays open with its own message (web-media R2, R3), and a press sends one `PATCH` with the stored `mediaId` F1, since no new file came; "Keep the current image" closes the control

#### Scenario: web-item-image/R1-S11 The Editor never calls `onBusy` from a mount effect
- **GIVEN** the `Editor` of the type in a StrictMode harness over the `ItemForm` of the pane (a component test), with a stored item and with a draft
- **WHEN** it mounts (including the simulated remount) and then an upload is started and ends
- **THEN** after the mount no `onBusy` call has been made, "Save" is enabled and the note reads "Saved" (for the draft "Not saved yet")
- **AND** after the start of the upload "Save" is disabled, and after its end it is enabled: the calls come from the control's own handlers only (web-content-items R7-S5; the StrictMode order of `ItemForm`'s `mounted` mark is not relied on)

#### Scenario: web-item-image/R1-S12 Discard and "Load saved version" set the image and the fields back
- **GIVEN** a stored image item (F1) with a changed caption, a replacement F9 uploaded and, in a further run, a replacement control open and empty (a component test over a stubbed API); in a second run the Save is answered 409 `VERSION_CONFLICT` and the server holds another image F2 and other texts
- **WHEN** the teacher confirms "Discard changes" after "Discard", and in the second run presses "Load saved version"
- **THEN** the image block shows F1 (in the second run F2), the caption and alt text hold the stored (or the server's) texts, no upload control is open, no field is marked and the footer reads "Saved"
- **AND** an upload still running when "Discard changes" is confirmed is aborted, and its late end changes nothing

#### Scenario: web-item-image/R1-S13 The editor's image shows a placeholder, then the image at its own ratio, or the failure
- **GIVEN** a stored image item whose file request is held (a browser test), then answered with a portrait PNG of 600 by 900 pixels, with a landscape PNG of 900 by 300 and with a PNG of 40 by 30, and in a further run answered with a network error
- **WHEN** the teacher opens the item
- **THEN** while held the block shows the frame of the View (4:3, the muted picture icon at `--icon-size-placeholder`, the `<img>` invisible but laid out as R3-S2 says); once loaded each image keeps its own ratio, is at most `--thumbnail-width` wide, is never upscaled (the small one stays 40 pixels wide) and is not cropped, with the divider edge and `--radius`
- **AND** on the network error the frame shows the picture icon, "The image could not be loaded." («Не удалось загрузить изображение.») with the alert icon and "Try again", "Replace image" works as usual, and "Try again" loads the file again

#### Scenario: web-item-image/R1-S14 The editor fits 360 px
- **GIVEN** a stored item with a 300-character caption and alt text with an unbroken 100-letter word and a portrait image, and a draft with the control open, at 360 CSS px, UI language `en`, and in a second run `ru` (`phone-chrome` and `phone-safari`)
- **WHEN** the editor is shown
- **THEN** the control, the image, the two fields and their hints stack in one column inside the pane, the hint under "Choose file" wraps, and the page has no horizontal scroll

#### Scenario: web-item-image/R1-S15 Every string of the type exists in both languages
- **GIVEN** `en.json` and `ru.json`, read by a bundle test (the copy table of design.md "Copy"; `␣` stands for U+00A0 in the `ru` texts, `{{max}}` for the limit through `Intl.NumberFormat`)
- **WHEN** the keys under `items.image` are read
- **THEN** each exists in both bundles with a non-empty text, the texts being (en / ru):
  - `file`: "Image file" / «Файл изображения»
  - `replace`: "Replace image" / «Заменить изображение»
  - `keep`: "Keep the current image" / «Оставить текущее изображение»
  - `uploaded`: "Image uploaded." / «Изображение загружено.»
  - `caption`: "Caption (optional)" / «Подпись (необязательно)»
  - `alt`: "Alt text (optional)" / «Альтернативный текст (необязательно)»
  - `altHint`: "Describes the image for people who cannot see it, and shows if it does not load. Leave it empty if the caption says the same." / «Описывает изображение для тех, кто его не видит, и␣показывается, если оно не загрузилось. Оставьте пустым, если подпись говорит то же.»
  - `errors.mediaId.REQUIRED`: "Upload an image." / «Загрузите изображение.»
  - `errors.mediaId.INVALID_FORMAT`: "Upload the image again." / «Загрузите изображение ещё раз.»
  - `errors.caption.TOO_LONG`: "The caption is longer than {{max}} characters. Shorten it." / «Подпись длиннее {{max}}␣символов. Сократите её.»
  - `errors.alt.TOO_LONG`: "The alt text is longer than {{max}} characters. Shorten it." / «Альтернативный текст длиннее {{max}}␣символов. Сократите его.»
  - `openFull`: "Open full size" / «Открыть в␣полном размере»
  - `loadFailed`: "The image could not be loaded." / «Не удалось загрузить изображение.»
  - `editorAlt`: "Uploaded image" / «Загруженное изображение»
  - `previewEmpty`: "The image appears here once you upload it." / «Изображение появится здесь после загрузки.»
- **AND** the `ru` texts follow the Russian rules of the design code (formal «вы», imperatives for messages, ё written as ё, U+00A0 after a one-letter word and between a number and its unit), and no other `items.image` key exists
