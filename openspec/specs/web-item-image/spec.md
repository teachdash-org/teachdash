# web-item-image Specification

## Purpose

The Image item type of lesson content: the teacher uploads an image and edits its
optional caption and alt text in the item editor, and the image is shown with its
caption and a full-size link to the student, on the preview page and in the outline row.

## Requirements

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

### Requirement: R2 Missing images and server errors stand at their fields

On Save the Editor's check SHALL stop a draft with no image: "Upload an image." stands at the upload area, which takes focus; nothing is sent. A 400 puts each message at its field by path `payload.mediaId`, `payload.caption` and `payload.alt`; `INVALID_FORMAT` at `payload.mediaId` reads "Upload the image again.", a too long caption or alt text names its limit, other codes use the shared messages. An error no field shows goes to the footer banner. Lengths are checked by the server only.

#### Scenario: web-item-image/R2-S1 Save with no image sends nothing and focuses the upload area
- **GIVEN** the draft of R1-S2 with the caption "A bus" typed and no file, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the message "Upload an image." («Загрузите изображение.») stands under the upload control with the alert icon, in the danger text, in a group (`tabindex="-1"`) that carries `aria-invalid="true"` and `aria-describedby` for the message, and focus is on that group
- **AND** no footer banner is shown (the group is the one marked control for the one key), the caption stays, and the note reads "Not saved yet"
- **AND** the message has no `role="alert"`, and pressing "Save" again with no file shows it once, not twice

#### Scenario: web-item-image/R2-S2 The image message goes when a file arrives, the field messages stay until the next Save
- **GIVEN** the item and the three messages of R2-S4 (first run), and the draft of R2-S1 with its message (second run), with a fake upload
- **WHEN** the teacher uploads an image through "Replace image" (first run) or the control (second run), then types in the caption, then presses "Save"
- **THEN** the message at the upload area is gone once the upload succeeds, the caption and alt text messages are still shown while the teacher types, and the press of "Save" removes them and runs the check and the request again
- **AND** a switch of the UI language does not bring the removed message back

#### Scenario: web-item-image/R2-S3 A 400 puts each message at its field, against the real backend for the lengths
- **GIVEN** an image draft with a file uploaded over the real backend, a caption of 1001 letters "a" and an alt text of 301 letters "a", UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the backend answers 400 `VALIDATION_FAILED` with `payload.caption` `TOO_LONG` and `payload.alt` `TOO_LONG`, the caption field shows "The caption is longer than 1,000 characters. Shorten it." and the alt field "The alt text is longer than 300 characters. Shorten it." (Russian «Подпись длиннее 1 000 символов. Сократите её.» and «Альтернативный текст длиннее 300 символов. Сократите его.», the numbers and units joined by U+00A0), each under its textarea with the alert icon, `aria-invalid="true"` and `aria-describedby`, and the typed texts stay
- **AND** focus is on the caption textarea, the first marked control in document order, and no footer banner is shown

#### Scenario: web-item-image/R2-S4 `payload.mediaId` `INVALID_FORMAT` says to upload the image again
- **GIVEN** a stored image item whose caption was edited, and a `PATCH` answering a mocked 400 `VALIDATION_FAILED` (a component test; the client check keeps such a payload from the real backend) with `errors` `payload.mediaId` `INVALID_FORMAT`, `payload.caption` `TOO_LONG` and `payload.alt` `TOO_LONG`, and in a second run `payload.mediaId` `INVALID_FORMAT` alone, UI language `en`, and in a third run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the upload area shows "Upload the image again." («Загрузите изображение ещё раз.»), the caption and the alt text show their own limit messages, each at its control, with no footer banner, and focus is on the upload area, the first marked control in document order
- **AND** "Replace image" is reachable in the marked group and opens the control as R1-S8 says; a file uploaded through it removes the message of the area (R2-S2)
- **AND** the typed values are kept and the footer note reads "Unsaved changes"

#### Scenario: web-item-image/R2-S5 Other codes use the shared messages and an unplaceable error goes to the banner
- **GIVEN** the item of R2-S4 and mocked 400s with `errors` `payload.caption` `REQUIRED`, `payload.alt` `INVALID_TYPE` and `payload.mediaId` `TOO_SHORT`; in a second run `[{field: "payload", code: "UNKNOWN_FIELD"}]`; in a third run `[{field: "payload.caption", code: "NO_SUCH_CODE"}]`
- **WHEN** the teacher presses "Save"
- **THEN** the first run shows "Fill this in." at the caption, "This value is not valid. Check it." at the alt text and "This value is too short." at the upload area (the `fieldErrors` messages), with no banner
- **AND** the second run shows the footer banner "Some of the entered values are not valid." (web-content-items R7-S13) and marks no field
- **AND** the third run shows no message at the caption (the bundle has no text for that code), marks no control and shows the same banner

#### Scenario: web-item-image/R2-S6 The messages fit 360 px in both languages
- **GIVEN** the three messages of R2-S4 shown together at 360 CSS px, UI language `en` and in a second run `ru` (`phone-chrome` and `phone-safari`)
- **WHEN** the editor is shown
- **THEN** every message wraps inside its field, nothing is clipped or truncated and the page has no horizontal scroll

### Requirement: R3 The student sees the image at its own ratio with a link to the full size

The View of `image` SHALL be one figure: a 4:3 frame with the muted placeholder icon only until the image has loaded, then the image at its own aspect ratio, never wider than the text column and never upscaled, with `alt` on the `<img>`, the caption below in muted `--text-base`, and under them the link "Open full size" to `/api/media/<mediaId>` in a new tab. A failed load shows the alt text, "The image could not be loaded." and "Try again". At 360 px the page does not scroll sideways.

#### Scenario: web-item-image/R3-S1 The View shows the image, the caption and the link
- **GIVEN** the `View` of `image` (a component test) over the content `{"url": "/api/media/<F1>", "caption": "A red bus", "alt": "A red double-decker bus"}` with the content language `en`, UI language `en`, and in a second run `ru` with the content `{"url": "/api/media/<F1>", "caption": "Ёлка", "alt": "Ёлка у дома"}` and content language `ru`
- **WHEN** it is rendered
- **THEN** one `<figure>` holds the `<img>` with `src` `/api/media/<F1>`, `alt` "A red double-decker bus", `loading="lazy"` and `decoding="async"`, and a `<figcaption>` "A red bus" in the content `lang`; after the figure the native link "Open full size" («Открыть в полном размере») has `href` `/api/media/<F1>`, `target="_blank"` and `rel="noopener noreferrer"`
- **AND** the link's accessible name is "Open full size (opens in a new tab)", the hidden suffix `content.opensInNewTab` in the UI `lang`, and its visible name is "Open full size" only
- **AND** the order in the DOM is image, caption, link, the image has the divider edge and `--radius`, and the caption is `--text-base` in `--color-text-muted`

#### Scenario: web-item-image/R3-S2 The 4:3 placeholder stands until the image has loaded
- **GIVEN** the student page or the preview with the file request held (a browser test), and a caption and the link
- **WHEN** the page is shown, and then the request is answered
- **THEN** while held a 4:3 frame (`--color-surface-sunken` with the divider edge and `--radius`) shows the picture icon at `--icon-size-placeholder` in the muted colour with `aria-hidden`, the `<img>` is in the page with a layout box over the frame, invisible (`opacity: 0`, absolutely positioned inside the frame; never `display: none` or `hidden`, which stop a lazy load), so it loads, and the caption and the link are already shown
- **AND** once the image has loaded the frame is gone and the image is shown with no icon
- **AND** in a further run the item is below the fold (the page not scrolled to it): the file request starts when the item nears the viewport, and the placeholder ends once it has loaded; the run is made in Chromium and in WebKit (`phone-safari`) alike

#### Scenario: web-item-image/R3-S3 A loaded image keeps its own ratio and is never wider than the column nor upscaled
- **GIVEN** the student page at 1280 CSS px with the text column `--reading-width` (40rem, 640 CSS px) and the files answered as a portrait PNG of 600 by 1200 pixels, a landscape PNG of 1600 by 1000, a PNG of 200 by 100 and a PNG of 800 by 1400 (a browser test)
- **WHEN** each item is loaded
- **THEN** the landscape image is as wide as the column (640 px) and 400 px high, the 800 by 1400 image is 640 px wide and 1120 px high (not shrunk into a 4:3 box, not cropped), the 600 by 1200 image is 600 by 1200 and the small one 200 by 100 and left-aligned (never upscaled)
- **AND** the page does not scroll sideways and the ratios of the displayed boxes equal the natural ratios to within one pixel

#### Scenario: web-item-image/R3-S4 The `alt` and the caption are optional
- **GIVEN** the `View` over the contents `{"url": "<u>"}`, `{"url": "<u>", "caption": "Only caption"}` and `{"url": "<u>", "alt": "Only alt"}` (a component test)
- **WHEN** each is rendered
- **THEN** the first has `alt=""` and no `<figcaption>`, the second has `alt=""` (the caption is not repeated as the `alt`) and the figcaption "Only caption", the third has `alt` "Only alt" and no `<figcaption>`
- **AND** the link "Open full size" is shown in all three, and `View` never throws on `null` or an unknown shape (it shows the muted line of R4-S3)

#### Scenario: web-item-image/R3-S5 A failed load shows the alt text, the message and "Try again"
- **GIVEN** the `View` over the content with the alt text "A red double-decker bus" and a caption, and in a second run with no alt text, the file request answered with a network error (a browser test), UI language `en` and in a third run `ru`
- **WHEN** the load fails
- **THEN** the 4:3 frame stays (the placeholder does not change size), holds the alt text "A red double-decker bus" in the content `lang` in the first run and the picture icon alone in the second, and under it the danger message with the alert icon "The image could not be loaded." (Russian «Не удалось загрузить изображение.») and the secondary button "Try again" («Повторить попытку») stand
- **AND** the message is a `role="alert"` announced once per failed image, the caption and the link "Open full size" stay as in the loaded state, and no word is clipped

#### Scenario: web-item-image/R3-S6 "Try again" loads the file again and focus stays on a named target
- **GIVEN** the failed state of R3-S5 over a request that fails once and then succeeds, and in a second run one that fails twice (a browser test)
- **WHEN** the student presses "Try again" with the mouse, and in a further run with the keyboard
- **THEN** a new request for the same URL is sent with the `<img>` mounted anew, while it is pending "Try again" keeps its label and focus and is `aria-disabled` (a second press sends nothing), and on success the frame, the message and the button are gone, the image is shown and focus is on "Open full size", never `<body>`
- **AND** in the second run after the failed retry the message and "Try again" stay and focus stays on "Try again"

#### Scenario: web-item-image/R3-S7 "Open full size" opens the file in a new tab, against the real backend
- **GIVEN** a student of a course, a lesson open for them with an image item, and a real uploaded PNG
- **WHEN** the student presses "Open full size" (a browser test)
- **THEN** a new tab opens at `/api/media/<mediaId>` of the same origin, the response is 200 with an image type, and the lesson tab stays as it was
- **AND** the browser can zoom the opened file; rendering of the file under the response CSP `sandbox` is a live check (design.md LC3)

#### Scenario: web-item-image/R3-S8 The student page shows the item with no answer form, against the real backend
- **GIVEN** a stored image item with a caption and an alt text in an open lesson, and a student, over the real backend
- **WHEN** the student opens the lesson
- **THEN** the page shows the item's figure with the image loaded from `/api/media/<mediaId>` (natural width above 0), the caption and the link, and no "Send" button, no answer field and no result
- **AND** the request for the file is answered 200, and in a Russian course the caption «Ворона на ёлке» is shown character by character

#### Scenario: web-item-image/R3-S9 The student view fits 360 px
- **GIVEN** the student page at 360 CSS px, UI language `en`, and in a second run `ru`, with a portrait image of 800 by 1400 pixels, an image of 3000 by 200 pixels, a caption of 300 characters with an unbroken 100-letter word, and a failed image with a long alt text (`phone-chrome` and `phone-safari`)
- **WHEN** the lesson is shown
- **THEN** no image is wider than the text column, the caption wraps, the failed state and the link wrap without clipping, and the page has no horizontal scroll

#### Scenario: web-item-image/R3-S10 The link is reached and activated by keyboard with a visible focus ring
- **GIVEN** the student page with an image item at 1280 CSS px (a browser test; skipped on WebKit, whose Tab does not reach links by default)
- **WHEN** the student tabs to "Open full size" and presses Enter
- **THEN** the link shows the focus ring (`--border-width-strong` outline in `--color-focus-ring`, `--focus-offset`), and Enter opens the new tab of R3-S7

### Requirement: R4 The preview and the outline row show the image item

"How students see it", the lesson preview page and the student page SHALL show one View over `project(payload)`, with local state only and the image read through `/api/media/<mediaId>`. The box follows the typed caption, alt text and image after its delay. A payload with no usable `mediaId` shows one muted line. The outline row SHALL read the caption's first non-blank line, else the alt text's, else the type name alone (blank as `isBlank`, R4-S5).

#### Scenario: web-item-image/R4-S1 `project` builds the student content from the payload
- **GIVEN** `project` of the entry (a unit test)
- **WHEN** it is called with `{"mediaId": "<canonical lowercase UUID>", "caption": "A bus", "alt": "A red bus"}`, with a blank caption and alt text, with a `mediaId` that is upper-case, malformed or contains `/` or `..`, and with `null`, `undefined`, a string and an array
- **THEN** the first gives `{"url": "/api/media/<id>", "caption": "A bus", "alt": "A red bus"}`, the second `{"url": "/api/media/<id>"}` with no `caption` and no `alt`, and every other call gives `{}` with no `url`, none throwing
- **AND** the strings are passed as typed, never trimmed

#### Scenario: web-item-image/R4-S2 The preview box follows the editor and sends no request
- **GIVEN** a stored image item open at 80rem and wider, UI language `en`, and a fake upload
- **WHEN** the teacher types " more" into the caption, changes the alt text, uploads a new image F9 and waits for the box's delay (300 ms)
- **THEN** under "How students see it" the box shows the View of R3 over the typed values, with `alt` and the caption changed, and after the upload the image of `/api/media/<F9>`, with no placeholder state kept from the old image
- **AND** the preview sent no request except the image `GET`, the box follows "Discard" and "Load saved version" back to the stored image, and the draft of R1-S2 shows the muted line "Appears here after you save the item." until its first Save

#### Scenario: web-item-image/R4-S3 A payload with no usable image shows one muted line, and the lesson preview page shows the same View
- **GIVEN** an image item whose payload has no usable `mediaId` (a component test: `{}` and a malformed id), UI language `en`, and in a second run `ru`; and a stored item with an image open in the lesson preview page (`/teacher/courses/<c>/lessons/<l>/preview`) over the real backend
- **WHEN** the box and the preview page are shown
- **THEN** the box shows the one muted `--text-base` line "The image appears here once you upload it." («Изображение появится здесь после загрузки.») in the UI `lang`, with no frame, no figure and no link
- **AND** the preview page shows the figure of R3-S1 with the image loaded, its caption and the link "Open full size"

#### Scenario: web-item-image/R4-S4 The outline row shows the caption, else the alt text, else the type name alone
- **GIVEN** the lesson page with stored image items with the caption "A red bus\nSecond line", with no caption and the alt text "\nA black cab", with a blank caption and alt text (a mocked list, since the backend rejects blank values: item-image R2), and with neither, at 80rem and wider, UI language `en`, and in a second run `ru`
- **WHEN** the rows are shown
- **THEN** the rows show the icon `tImage`, "Image" («Картинка») and the texts "A red bus", "A black cab", "" and "" in the normal text colour, so the last two show the type name alone, and their accessible names are "Image, A red bus", "Image, A black cab" and "Image" («Картинка, …»)
- **AND** a 300-character caption wraps in the row and is never clamped, and the draft row of R1-S2 reads "Image" and "Not saved yet"

#### Scenario: web-item-image/R4-S5 `outlineText` takes the first non-blank line
- **GIVEN** `outlineText` of the entry (a unit test)
- **WHEN** it is called with a caption "\n\n  First line \nSecond", with a blank caption and the alt text " Alt line\nmore", with a caption of U+00A0 only, with only a `mediaId`, with `{"caption": 5}` and with `null`
- **THEN** it returns "First line", "Alt line", "\u00a0" (not blank, as web-item-image/R1-S6 stores it), "", "" and "", never throwing, so a row with no text shows the type name alone and never "Image Image"
- **AND** a line is blank as `isBlank` says (Java whitespace, so U+00A0 is not blank) and is cut of that whitespace at both ends, never by JavaScript `trim()`, which would turn the U+00A0 caption of R1-S6 into ""
