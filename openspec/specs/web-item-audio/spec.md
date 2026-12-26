# web-item-audio Specification

## Purpose

The Audio item type of lesson content: the teacher uploads an audio file and edits its
optional script and whether it is hidden from students in the item editor, and the audio
is played in a native player with its transcript to the student, on the preview page and
in the outline row.

## Requirements

### Requirement: R1 The teacher adds an Audio item, uploads its file and edits the script

The client SHALL register the type `audio`. The Editor SHALL show the upload control first (pick or drop, no paste), then the file in a native player, "Script (optional)" and the checkbox "Hide the script from students", and send `{mediaId, script?, scriptHidden?}` with a blank script and an unticked box left out, and no flag without a script. With no stored flag, the box opens ticked only for a blank script. "Replace audio" uploads a new file and swaps the id; a running upload disables Save.

#### Scenario: web-item-audio/R1-S1 The registry entry of the type
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entry of `audio` is read, `initialPayload` is called with "en" and "ru" and `draftPayload` is called twice
- **THEN** it is the seventeenth entry (index 16, appended last), its names are the keys `items.types.audio.short`, `.full` and `.description` ("Audio", "Audio", "A recording to listen to, with an optional script."; «Аудио», «Аудио», «Запись для прослушивания, при желании с␣текстом.») and its icon is `tAudio`
- **AND** `initialPayload` returns `null`, each call of `draftPayload` returns a new object with no `mediaId`, the entry has no `draftFocus`, no `answerBody`, no `check` and no `AnswerResult`, and `image` stays the only entry with `draftFocus` (web-content-items R7-S18)
- **AND** the picker lists it in the group "Material" after "Image" and before "Video", and it is not the last entry of the picker

#### Scenario: web-item-audio/R1-S2 A pick opens a draft with the upload control first and focus on the Title
- **GIVEN** the lesson page of a course with the content language `en`, a part with no item and the picker open, UI language `en`, and in a second run `ru`
- **WHEN** the teacher activates "Audio" («Аудио»)
- **THEN** no create request is sent (the only request is the limits request of the upload control), and below "Title (optional)" the pane shows, in this order, the upload control for audio in a group named "Audio file" («Аудиофайл») with "Choose file", its hint "or drop an audio file here" and its formats line "MP3 or M4A, up to 30 MB." (web-media R1), the empty textarea "Script (optional)" («Текст записи (необязательно)»), the ticked checkbox "Hide the script from students" («Скрыть текст от учеников»), and then "Save", "Discard" and the note "Not saved yet"
- **AND** no player is shown before a file exists, and under "How students see it" stands the muted line of a draft (web-content-items R15-S2)
- **AND** focus is on the Title field as for every draft whose entry has no `draftFocus` (web-content-items R15-S1), and the tab order is Title, "Choose file", "Script (optional)", the checkbox, "Save", "Discard"
- **AND** the upload control takes no paste: a paste of an audio file starts nothing (web-media R1-S7)

#### Scenario: web-item-audio/R1-S3 A picked or dropped file is uploaded at once
- **GIVEN** the draft of R1-S2 with a fake upload that holds the request (a browser test)
- **WHEN** an MP3 file is picked with "Choose file", in a further run an M4A file is dropped on the zone, and in a third run a file of another kind (a PDF) is picked with "Choose file" and the fake upload answers 415 `UNSUPPORTED_FILE_TYPE`
- **THEN** in the MP3 and M4A runs the upload starts: the control shows the file name and the progress, "Save" is natively disabled and the note reads "Wait for the upload to finish" («Дождитесь окончания загрузки»)
- **AND** the control sends the picked MP3 and the dropped M4A as the browser gives them, with no type check in the browser for audio
- **AND** in the PDF run the file is sent as the browser gives it (`toUploadBlob` in `ui/MediaUpload.tsx` checks no type for audio), the control shows "Use MP3 or M4A" («Выберите MP3 или M4A») as web-media R3-S4 says, no player and no "Replace audio" appear, no `mediaId` is set and the draft stays without a file, and a following "Save" sends no `POST` (the client check of R2-S1 stops it)

#### Scenario: web-item-audio/R1-S4 A successful upload shows the player and moves the focus to "Replace audio"
- **GIVEN** the draft of R1-S2 with a fake upload, focus on "Choose file" or inside the control, and in a second run focus on `<body>` when the upload ends, and in a third run the teacher typing in "Script (optional)" when it ends
- **WHEN** a file is picked and the upload succeeds with the id F1
- **THEN** in the first two runs the upload control is gone, the native player shows with the `src` `/api/media/<F1>`, and the quiet button "Replace audio" («Заменить аудио») stands in the control's place with the focus on it
- **AND** a polite status reads "Audio uploaded." («Аудио загружено.»), "Save" is enabled, and the footer note reads "Not saved yet"
- **AND** in the third run focus and the caret stay in the textarea, and the status is announced the same
- **AND** the player is a native `<audio controls preload="metadata">` with `aria-label` "Audio" («Аудио») in the UI `lang`, with no `autoplay`, no `loop` and no `controlsList`, and no file name is shown anywhere

#### Scenario: web-item-audio/R1-S5 The first Save creates the item, against the real backend
- **GIVEN** the draft of R1-S2 over the real backend, with a generated MP3 (ID3-prefixed bytes) uploaded through the control
- **WHEN** the teacher types the script "**Clerk:** Good morning.\n**Tom:** Two tickets, please.", unticks the box, leaves the item title empty and presses "Save"; in a second run, in a Russian course, a generated M4A (`ftyp M4A ` bytes) with the script «Ворона на ёлке» and the checkbox left ticked; in a third run no script and the box left ticked
- **THEN** one `POST` is sent with exactly `{"type": "audio", "payload": {"mediaId": "<F1>", "script": "**Clerk:** Good morning.\n**Tom:** Two tickets, please."}}` and no `title` key (web-content-items R16), the answer is 201, the footer reads "Saved", `?item=` holds the new id, the player stays shown and the row reads "Audio" with "**Clerk:** Good morning."
- **AND** the second run's payload has exactly `mediaId`, `script` (character by character) and `"scriptHidden": true`, and the row reads «Аудио» with «Ворона на ёлке»
- **AND** the third run's payload has exactly `mediaId` and the row reads "Audio" alone

#### Scenario: web-item-audio/R1-S6 A blank script and an unticked box are left out and the typed text stays
- **GIVEN** an audio draft with an uploaded file (a component test over a stubbed save), in separate runs with the script "", "   ", "\n\t" and a single no-break space U+00A0
- **WHEN** the teacher presses "Save"
- **THEN** the first three payloads have exactly `mediaId`, with no `script` and no `scriptHidden` key, although the box is ticked, no message is shown and the field keeps the typed text
- **AND** the no-break space is not blank: that payload holds `"script": "\u00a0"` and `"scriptHidden": true`
- **AND** a script " Spaced   line <b>Hi</b> $x^2$ \n\nSecond " is sent character by character, never trimmed or normalised, with `"scriptHidden": true`
- **AND** a ticked box sends `"scriptHidden": true` only with a script that is not blank, and unticking it drops the key: `false` is never sent, and a stored `"scriptHidden": false` opens unticked, also with a blank script

#### Scenario: web-item-audio/R1-S7 A stored item opens with its player and no upload control
- **GIVEN** a stored audio item with `{"mediaId": "<F1>", "script": "Old script", "scriptHidden": true}` and `version` 1
- **WHEN** the teacher opens it
- **THEN** the player shows with the `src` `/api/media/<F1>`, the quiet button "Replace audio" stands under no upload control, the textarea holds "Old script", the checkbox is ticked, and no limits request is sent
- **AND** the footer reads "Saved": opening changes nothing, and a letter typed into the script and saved sends one `PATCH` with `version` 1, the same `mediaId`, the new script and `"scriptHidden": true`

#### Scenario: web-item-audio/R1-S8 "Replace audio" opens the control and "Keep the current audio" closes it
- **GIVEN** the stored item of R1-S7, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Replace audio", and then "Keep the current audio" («Оставить текущее аудио»)
- **THEN** after the first press the upload control is shown with the quiet button "Keep the current audio", "Replace audio" is gone, the player stays visible, and focus is on "Choose file"
- **AND** after the second the control is gone, "Replace audio" is back with the focus on it, and the footer still reads "Saved"

#### Scenario: web-item-audio/R1-S9 A successful replacement swaps the id and the old file stays in the library
- **GIVEN** the stored item of R1-S7 with the control open and the old player in the page (a browser test, a stubbed API)
- **WHEN** another file is uploaded with the id F9, and "Save" is pressed
- **THEN** the control closes, the old `<audio>` element is detached and a new `<audio>` element with the `src` `/api/media/<F9>` is attached (the playback itself is LC8), "Audio uploaded." is announced, and the script and the checkbox are unchanged
- **AND** the `PATCH` payload has `mediaId` F9 and the script and the flag as shown, and no request deletes or changes the file F1

#### Scenario: web-item-audio/R1-S10 A running upload holds Save, and an open replacement that gives no file changes nothing
- **GIVEN** the stored item of R1-S7 with the control open and the upload held, and in further runs the upload canceled with "Cancel" and failed with a network error
- **WHEN** the teacher presses "Save" while the upload runs, and later after the cancel or the failure, with a letter typed into the script
- **THEN** while the upload runs "Save" is natively disabled (a component test; in a browser test also with the disabled opacity, which jsdom cannot compute), the note reads "Wait for the upload to finish", the press sends nothing, the fields stay editable and "Discard" stays enabled
- **AND** after the cancel or the failure "Save" is enabled, the control stays open with its own message (web-media R2, R3), and a press sends one `PATCH` with the stored `mediaId` F1, since no new file came; "Keep the current audio" closes the control

#### Scenario: web-item-audio/R1-S11 The Editor never calls `onBusy` from a mount effect
- **GIVEN** the `Editor` of the type in a StrictMode harness over the `ItemForm` of the pane (a component test), with a stored item and with a draft
- **WHEN** it mounts (including the simulated remount) and then an upload is started and ends
- **THEN** after the mount no `onBusy` call has been made, "Save" is enabled and the note reads "Saved" (for the draft "Not saved yet")
- **AND** after the start of the upload "Save" is disabled, and after its end it is enabled: the calls come from the control's own handlers only (web-content-items R7-S5)

#### Scenario: web-item-audio/R1-S12 Discard and "Load saved version" set the file and the fields back
- **GIVEN** a stored audio item (F1) with a changed script, the box ticked, a replacement F9 uploaded and, in a further run, a replacement control open and empty (a component test over a stubbed API); in a second run the Save is answered 409 `VERSION_CONFLICT` and the server holds another file F2 and other values
- **WHEN** the teacher confirms "Discard changes" after "Discard", and in the second run presses "Load saved version"
- **THEN** the player shows F1 (in the second run F2), the script and the checkbox hold the stored (or the server's) values, no upload control is open, no field is marked and the footer reads "Saved"
- **AND** an upload still running when "Discard changes" is confirmed is aborted, and its late end changes nothing

#### Scenario: web-item-audio/R1-S13 The editor fits 360 px and the player takes the width of its area
- **GIVEN** a stored item with a 300-character script holding an unbroken 100-letter word, and a draft with the control open, at 360 CSS px and at 1280 CSS px, UI language `en`, and in a second run `ru` (`desktop-chromium`, `phone-chrome` and `phone-safari`)
- **WHEN** the editor is shown
- **THEN** the control, the player, the script and the checkbox stack in one column, the hint under "Choose file" wraps, and the page has no horizontal scroll
- **AND** the player's width is that of the upload area: at 360 px the pane's width, at 1280 px at most `--content-width`, and the native controls are not restyled (no border, radius or colour on the element)

#### Scenario: web-item-audio/R1-S14 Every string of the type exists in both languages
- **GIVEN** `en.json` and `ru.json`, read by a bundle test (the copy table of design.md "Copy"; `␣` stands for U+00A0 in the `ru` texts, `{{max}}` for the limit through `Intl.NumberFormat`)
- **WHEN** the keys under `items.audio` are read
- **THEN** each exists in both bundles with a non-empty text, the texts being (en / ru):
  - `replace`: "Replace audio" / «Заменить аудио»
  - `keep`: "Keep the current audio" / «Оставить текущее аудио»
  - `uploaded`: "Audio uploaded." / «Аудио загружено.»
  - `script`: "Script (optional)" / «Текст записи (необязательно)»
  - `hide`: "Hide the script from students" / «Скрыть текст от учеников»
  - `transcript`: "Show transcript" / «Показать расшифровку»
  - `previewEmpty`: "The audio appears here once you upload it." / «Аудио появится здесь после загрузки.»
  - `errors.mediaId.REQUIRED`: "Upload an audio file." / «Загрузите аудиофайл.»
  - `errors.mediaId.INVALID_FORMAT`: "Upload the audio again." / «Загрузите аудио ещё раз.»
  - `errors.script.TOO_LONG`: "The script is longer than {{max}} characters. Shorten it." / «Текст записи длиннее {{max}}␣символов. Сократите его.»
- **AND** the `ru` texts follow the Russian rules of the design code (formal «вы», imperatives for messages, ё written as ё, U+00A0 between a number and its unit), no other `items.audio` key exists, and the group name and the player name reuse `media.upload.labelAudio` and `items.types.audio.full` ("Audio file" / «Аудиофайл», "Audio" / «Аудио»)

#### Scenario: web-item-audio/R1-S15 A stored item opens unchanged, ticked with no script and unticked with a script and no flag
- **GIVEN** a stored audio item (a component test over a stubbed API) with `{"mediaId": "<F1>"}`, in a second run with `{"mediaId": "<F1>", "scriptHidden": true}`, and in a third run with `{"mediaId": "<F1>", "script": "Old script"}`
- **WHEN** the teacher opens it
- **THEN** the checkbox is ticked in the first two runs and unticked in the third, and in every run the footer reads "Saved" and no write request is sent
- **AND** in the first run a script "Hello" typed and saved sends a `PATCH` whose payload has exactly `mediaId`, `script` and `"scriptHidden": true`
- **AND** in the second run a letter typed into the script and deleted leaves the note "Unsaved changes", and "Save" sends a `PATCH` whose payload has exactly `mediaId`
- **AND** in the third run an edited script, saved, sends a `PATCH` whose payload has `mediaId` and `script` and no `scriptHidden` key

#### Scenario: web-item-audio/R1-S16 Unticking with a blank script is not saved
- **GIVEN** an audio draft with an uploaded file and a blank script, in a second run a stored item `{"mediaId": "<F1>"}`, and in a third run a draft with no file yet (a component test over a stubbed API)
- **WHEN** the teacher unticks the box
- **THEN** the box stays unticked, no write request is sent, and the footer note stays "Not saved yet" (in the second run "Saved")
- **AND** a file then uploaded with the id F9 (in the first two runs through "Replace audio", in the third as the first file) leaves the box unticked, and a script "Hello" typed next and saved sends a payload with `mediaId` F9 and `script` and no `scriptHidden` key
- **AND** in a fourth run the draft of the first run is saved with the box unticked and the script still blank: the payload has exactly `mediaId`, the box stays unticked, and when the teacher opens another item and then this one again, the box is ticked

#### Scenario: web-item-audio/R1-S17 The box reads ticked after the window crosses 64rem
- **GIVEN** the lesson page at 64rem and wider with an audio draft with an uploaded file and a blank script, the box untouched, and in a second run unticked (a component test)
- **WHEN** the window crosses to below 64rem and back
- **THEN** the box is ticked in both runs
- **AND** in the first run a script "Hello" typed and saved sends a payload with `"scriptHidden": true`

### Requirement: R2 Missing files and server errors stand at their fields

On Save the Editor's check SHALL stop a draft with no file: "Upload an audio file." stands at the upload area, which takes focus; nothing is sent. A 400 puts each message at its field by path `payload.mediaId`, `payload.script` and `payload.scriptHidden`; `INVALID_FORMAT` at `payload.mediaId` reads "Upload the audio again.", a too long script names its limit, other codes use the shared messages. An error no field shows goes to the footer banner.

#### Scenario: web-item-audio/R2-S1 Save with no file sends nothing and focuses the upload area
- **GIVEN** the draft of R1-S2 with the script "Hello" typed and no file, UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the message "Upload an audio file." («Загрузите аудиофайл.») stands under the upload control with the alert icon, in the danger text, in a group (`tabindex="-1"`) that carries `aria-invalid="true"` and `aria-describedby` for the message, and focus is on that group
- **AND** no footer banner is shown (the group is the one marked control for the one key), the script stays, and the note reads "Not saved yet"
- **AND** the message has no `role="alert"`, and pressing "Save" again with no file shows it once, not twice

#### Scenario: web-item-audio/R2-S2 The file message goes when a file arrives, the field messages stay until the next Save
- **GIVEN** the item and the messages of R2-S4 (first run), and the draft of R2-S1 with its message (second run), with a fake upload
- **WHEN** the teacher uploads a file through "Replace audio" (first run) or the control (second run), then types in the script, then presses "Save"
- **THEN** the message at the upload area is gone once the upload succeeds, the script and checkbox messages are still shown while the teacher types, and the press of "Save" removes them and runs the check and the request again
- **AND** a switch of the UI language does not bring the removed message back

#### Scenario: web-item-audio/R2-S3 A 400 puts the script message at the script, against the real backend
- **GIVEN** an audio draft with a generated MP3 uploaded over the real backend and a script of 20001 letters "a", UI language `en`, and in a second run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the backend answers 400 `VALIDATION_FAILED` with `payload.script` `TOO_LONG`, the script field shows "The script is longer than 20,000 characters. Shorten it." (Russian «Текст записи длиннее 20 000 символов. Сократите его.», the number and unit joined by U+00A0) under the textarea with the alert icon, `aria-invalid="true"` and `aria-describedby`, and the typed text stays
- **AND** focus is on the script textarea, the first marked control, and no footer banner is shown

#### Scenario: web-item-audio/R2-S4 `payload.mediaId` `INVALID_FORMAT` says to upload the audio again
- **GIVEN** a stored audio item whose script was edited, and a `PATCH` answering a mocked 400 `VALIDATION_FAILED` (a component test; the client check keeps such a payload from the real backend) with `errors` `payload.mediaId` `INVALID_FORMAT`, `payload.script` `TOO_LONG` and `payload.scriptHidden` `INVALID_TYPE`, and in a second run `payload.mediaId` `INVALID_FORMAT` alone, UI language `en`, and in a third run `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the upload area shows "Upload the audio again." («Загрузите аудио ещё раз.»), the script shows its limit message, and the checkbox shows "This value is not valid. Check it." (the shared message) under it, each at its own control, with no footer banner, and focus is on the upload area, the first marked control in document order
- **AND** "Replace audio" is reachable in the marked group and opens the control as R1-S8 says; a file uploaded through it removes the message of the area (R2-S2)
- **AND** the typed values are kept and the footer note reads "Unsaved changes"

#### Scenario: web-item-audio/R2-S5 Other codes use the shared messages and an unplaceable error goes to the banner
- **GIVEN** the item of R2-S4 and mocked 400s with `errors` `payload.script` `REQUIRED`, `payload.mediaId` `INVALID_TYPE` and `payload.scriptHidden` `INVALID_TYPE`; in a second run `[{field: "payload", code: "UNKNOWN_FIELD"}]` and in a third run `[{field: "payload", code: "INVALID_FORMAT"}]`; in a fourth run `[{field: "payload.script", code: "NO_SUCH_CODE"}]`
- **WHEN** the teacher presses "Save"
- **THEN** the first run shows "Fill this in." at the script, "This value is not valid. Check it." at the upload area and at the checkbox (the `fieldErrors` messages), with no banner
- **AND** the second and third runs show the footer banner "Some of the entered values are not valid." (web-content-items R7-S13) and mark no field
- **AND** the fourth run shows no message at the script (the bundle has no text for that code), marks no control and shows the same banner

#### Scenario: web-item-audio/R2-S6 The messages fit 360 px in both languages
- **GIVEN** the messages of R2-S4 shown together at 360 CSS px, UI language `en` and in a second run `ru` (`phone-chrome` and `phone-safari`)
- **WHEN** the editor is shown
- **THEN** every message wraps inside its field, nothing is clipped or truncated and the page has no horizontal scroll

### Requirement: R3 The student hears the audio in a native player and opens the transcript

The View of `audio` SHALL be a column with a native `<audio controls preload="metadata">` named "Audio" on `/api/media/<mediaId>`, full width of its column, with no file name and no custom control, and, when the payload has a script, under it a native `<details>` "Show transcript" holding the script through `Content`. A hidden or absent script shows no `<details>`. At 360 px the page does not scroll sideways.

#### Scenario: web-item-audio/R3-S1 The View shows the player and a closed transcript
- **GIVEN** the `View` of `audio` (a component test) over the content `{"url": "/api/media/<F1>", "script": "**Clerk:** Good morning.\n\n**Tom:** Two tickets."}` with the content language `en`, UI language `en`, and in a second run `ru` with the script «Ёлка у дома.» and content language `ru`
- **WHEN** it is rendered
- **THEN** the column holds one `<audio>` with `src` `/api/media/<F1>`, `controls`, `preload="metadata"`, `aria-label` "Audio" («Аудио») and the `<audio>` itself carrying `lang` of the UI language (the View root carries the course `lang`), and no `autoplay`, `loop` or `controlsList`; after it one `<details>`, not open, whose `<summary>` reads "Show transcript" («Показать расшифровку») and itself carries `lang` of the UI language
- **AND** the script is rendered by `Content` inside the `<details>` in the content `lang` (the bold names are `<strong>`), the file name and the URL are in no text node, and the View holds no `<button>`, no speed, download or volume control of its own
- **AND** (a targeted Playwright browser test, since jsdom applies no CSS-module rule) the player has `inline-size: 100%` of the column and `min-inline-size: 0`, and the `<details>` has `min-inline-size: 0`, read by `getComputedStyle`

#### Scenario: web-item-audio/R3-S2 No script or a hidden script shows the player only
- **GIVEN** the `View` over the contents `{"url": "<u>"}` and `{"url": "<u>", "script": ""}` (a component test), and a stored item with `"scriptHidden": true` and a script, read by a student over the real backend (a browser test)
- **WHEN** each is shown
- **THEN** the first two show the `<audio>` and no `<details>`, no summary and no empty line
- **AND** the student page of the hidden item shows the player and no "Show transcript", and no text of the script is anywhere in the page's HTML (the backend sends no `script`, item-audio R1-S7), and no "Send" button, answer field or result is shown

#### Scenario: web-item-audio/R3-S3 The transcript opens and closes natively with a visible focus ring
- **GIVEN** the student page with an audio item and a script of three paragraphs at 1280 CSS px (a browser test)
- **WHEN** the student presses the summary with the mouse, and in a further run tabs to it and presses Enter, then Space
- **THEN** the `<details>` toggles each time (`open` set and removed), the summary text stays "Show transcript" open or closed, the marker is the browser's native one, and the three paragraphs show below the summary when it is open, with the player and its playback state untouched
- **AND** the focused summary shows the focus ring (`--border-width-strong` outline in `--color-focus-ring`, `--focus-offset`), and the summary has no `role`, `aria-expanded` or key handler of the page's own

#### Scenario: web-item-audio/R3-S4 The player requests only the metadata and never starts alone, against the real backend
- **GIVEN** a student of a course, a lesson open for them with an audio item over a generated MP3 (ID3-prefixed bytes), and the page not yet scrolled to it
- **WHEN** the student opens the lesson (a browser test)
- **THEN** the page shows the player with `src` `/api/media/<mediaId>`, no request for the file is answered with anything but 200 or 206, the element is paused, `autoplay` is `false`, and nothing plays before the student presses play
- **AND** the real decoding of an MP3 and an M4A, the playback and the seeking are live checks (design.md LC1, LC2), not proofs of this scenario: a generated file is not a real recording

#### Scenario: web-item-audio/R3-S5 The student page shows the item with no answer form, against the real backend
- **GIVEN** a stored audio item with a script in an open lesson, a student, over the real backend, and in a Russian course the script «Ворона на ёлке»
- **WHEN** the student opens the lesson
- **THEN** the page shows the item's player and "Show transcript", and after the press the script, with the Russian text character by character
- **AND** no "Send" button, no answer field and no result is shown

#### Scenario: web-item-audio/R3-S6 The student view fits 360 px
- **GIVEN** the student page at 360 CSS px, UI language `en`, and in a second run `ru`, with an audio item whose script holds 20000 characters, an unbroken 100-letter word, a long list and a table, the transcript open (`phone-chrome` and `phone-safari`)
- **WHEN** the lesson is shown
- **THEN** the player is as wide as the text column, the script wraps (a table scrolls inside its own region, as `Content` does, web-content-items R6), and the page has no horizontal scroll
- **AND** the summary and its marker wrap or stay on one line without clipping

### Requirement: R4 The preview and the outline row show the audio item

"How students see it", the lesson preview page and the student page SHALL show one View over `project(payload)`, with local state only. `project` drops the script when `scriptHidden` is `true` or the script is blank. A payload with no usable `mediaId` shows one muted line. The outline row SHALL read the first non-blank line of the script, else the type name alone (blank as `isBlank`, R4-S5); no audio length is shown.

#### Scenario: web-item-audio/R4-S1 `project` builds the student content from the payload
- **GIVEN** `project` of the entry (a unit test)
- **WHEN** it is called with `{"mediaId": "<canonical lowercase UUID>", "script": "Hello", "scriptHidden": false}`, with the same and `"scriptHidden": true`, with no script and with a blank script (`""`, `"  "`), with a `mediaId` that is upper-case, malformed or contains `/` or `..`, and with `null`, `undefined`, a string and an array
- **THEN** the first gives `{"url": "/api/media/<id>", "script": "Hello"}`, the second, the third and the fourth give `{"url": "/api/media/<id>"}` with no `script` key, and every other call gives `{}` with no `url`, none throwing
- **AND** the script is passed as typed, never trimmed, and a script of U+00A0 only is not blank and is kept

#### Scenario: web-item-audio/R4-S2 The preview box follows the editor and sends no request
- **GIVEN** a stored audio item with a script open at 80rem and wider, UI language `en`, and a fake upload
- **WHEN** the teacher types " more" into the script, ticks "Hide the script from students", unticks it, uploads a new file F9 and waits for the box's delay (300 ms) after each step
- **THEN** under "How students see it" the box shows the View of R3 over the typed values: the script changed in the closed transcript, no summary while the box is ticked, the summary again when it is unticked, and after the upload a player with `src` `/api/media/<F9>`
- **AND** the preview sent no request except the media `GET` of the player, the box follows "Discard" and "Load saved version" back to the stored values, and the draft of R1-S2 shows the muted line "Appears here after you save the item." until its first Save

#### Scenario: web-item-audio/R4-S3 A payload with no usable file shows one muted line, and the lesson preview page shows the same View
- **GIVEN** an audio item whose payload has no usable `mediaId` (a component test: `{}` and a malformed id), UI language `en`, and in a second run `ru`; and a stored item with a file open in the lesson preview page (`/teacher/courses/<c>/lessons/<l>/preview`) over the real backend
- **WHEN** the box and the preview page are shown
- **THEN** the box shows one muted line "The audio appears here once you upload it." («Аудио появится здесь после загрузки.») whose element carries `lang` of the UI language (a component test), with the `--text-base` size and the muted colour read in a targeted Playwright browser test, with no player and no transcript
- **AND** the preview page shows the View of R3-S1 with the player and the transcript row

#### Scenario: web-item-audio/R4-S4 The outline row shows the first script line, else the type name alone
- **GIVEN** the lesson page with stored audio items with the script "\n**Clerk:** Good morning.\nSecond line", with a hidden script "Secret line" and `"scriptHidden": true`, with a blank script (a mocked list, since the backend rejects blank values: item-audio R2), and with no script, at 80rem and wider, UI language `en`, and in a second run `ru`
- **WHEN** the rows are shown
- **THEN** the rows show the icon `tAudio`, "Audio" («Аудио») and the texts "**Clerk:** Good morning.", "Secret line", "" and "" (the normal text colour is asserted in a targeted Playwright browser test, not in jsdom), so the last two show the type name alone, and their accessible names are "Audio, **Clerk:** Good morning.", "Audio, Secret line", "Audio" and "Audio"
- **AND** the Markdown marks are shown as written, no audio length is shown (D8), a 300-character first line wraps in the row and is never clamped, and the draft row of R1-S2 reads "Audio" and "Not saved yet"

#### Scenario: web-item-audio/R4-S5 `outlineText` takes the first non-blank line
- **GIVEN** `outlineText` of the entry (a unit test)
- **WHEN** it is called with a script "\n\n  First line \nSecond", with a script of U+00A0 only, with only a `mediaId`, with `{"script": 5}` and with `null`
- **THEN** it returns "First line", "\u00a0" (not blank, as web-item-audio/R1-S6 stores it), "", "" and "", never throwing, so a row with no text shows the type name alone and never "Audio Audio"
- **AND** a line is blank as `isBlank` says (Java whitespace, so U+00A0 is not blank) and is cut of that whitespace at both ends, never by JavaScript `trim()`, and the Markdown is not removed
