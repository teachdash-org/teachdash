# web-item-photo-answer Specification

## Purpose

The Photo answer item type of lesson content: the teacher writes a task and sets the
number of photos (1 to 5) in the item editor; the student takes or chooses up to that many
photos of written work, which upload as they are chosen and are sent as the answer; a
stored answer shows its photos as thumbnails that open full size.

## Requirements

### Requirement: R1 The teacher adds a Photo answer item, edits its task and number of photos, and previews it

The client SHALL register the type `photo-answer` (nineteenth entry; group "Recorded answers", after Voice recording). Its Editor SHALL hold "Task" (Markdown, required) and "Number of photos" (a select, 1 to 5, default 1), emit `{prompt, maxPhotos}`, and show a client check and a 400 at `payload.prompt|maxPhotos`. "How students see it" SHALL show the prompt and one disabled "Take or choose a photo".

#### Scenario: web-item-photo-answer/R1-S1 The registry entry of the type
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entry of `photo-answer` is read, `initialPayload` is called with "en" and with "ru" (twice), and `outlineText`, `answerBody` and `check` are called
- **THEN** it is the nineteenth entry (index 18, the last of `ITEM_TYPES` but one: only `wordlist` follows it), its names are the keys `items.types.photoAnswer.short`, `.full` and `.description` ("Photo", "Photo answer", "The student sends photos of written work."; «Фото», «Ответ фотографией», «Ученик присылает фотографии письменной работы.») and its icon is the catalogue's `tPhotoAnswer`
- **AND** `initialPayload` returns a new object each call, `{"prompt": "Describe what students should photograph.", "maxPhotos": 1}` in the first run and `{"prompt": "Опишите, что ученикам нужно сфотографировать.", "maxPhotos": 1}` in the second, the prompt being in the UI language whatever `lang` is
- **AND** the entry has no `draftPayload` and no `draftFocus` (`image` stays the only entry with `draftFocus`, web-content-items R7-S18), and has `answerBody`, `check` and `AnswerResult`; `answerBody({"mediaIds": ["<uuid>", "<uuid>"]})` returns `{"mediaIds": ["<uuid>", "<uuid>"]}` in that order and nothing else
- **AND** `outlineText({"prompt": "\n\nFirst line\nSecond line", "maxPhotos": 1})` returns "First line" (the first non-blank line as written, blank by the shared `isBlank`, no Markdown stripping) and `""` for a blank or non-string prompt and for `null`, and never throws
- **AND** the picker lists it under the group label "Recorded answers" («Ответ записью») after "Voice recording", and a pick creates it at once (web-content-items R2-S33)

#### Scenario: web-item-photo-answer/R1-S2 `project` gives the student's content and drops what a student cannot use
- **GIVEN** the entry's `project` (a unit test) and the payloads `{"prompt": "Photograph it.", "maxPhotos": 3}`, `{"prompt": "Photograph it.", "maxPhotos": 0}`, `{"prompt": "Photograph it.", "maxPhotos": 6}`, `{"prompt": "Photograph it.", "maxPhotos": "3"}`, `{"prompt": "Photograph it.", "maxPhotos": 2.5}`, `{"prompt": 5, "maxPhotos": 1}` and `null`
- **WHEN** `project` is called with each
- **THEN** the results are `{"prompt": "Photograph it.", "maxPhotos": 3}`, `{"prompt": "Photograph it."}` for the next four payloads, `{"prompt": ""}` and `{"prompt": ""}`: `maxPhotos` only when it is a JSON integer from 1 to 5, the prompt as written (never trimmed), and the call is total and never throws
- **AND** the backend's student projection `{prompt, maxPhotos}` is accepted by the View unchanged, so the share preview and the student page use the same View

#### Scenario: web-item-photo-answer/R1-S3 The Editor is a task area and a number-of-photos select, named and in order
- **GIVEN** a selected Photo answer item at 80rem and wider, in a second run at 360 CSS px, and in a third run with the UI language `ru` (a component test, and a Playwright test for the computed width)
- **WHEN** the editor is shown and the teacher presses Tab from the Title field
- **THEN** after the Title field the controls are, in this order and one column `--space-block` apart, a native text area labelled "Task" («Задание») with six rows, a native `<select>` labelled "Number of photos" («Количество фотографий») with the options 1, 2, 3, 4 and 5 and the payload's number chosen, then the footer's "Save" and "Discard"
- **AND** the select is `--answer-width` wide and is described (`aria-describedby`) by the hint "The most photos a student can send, from 1 to 5." («Наибольшее число фотографий, которое ученик может отправить, от 1 до 5.»), in `--text-small` muted; the text area is full width
- **AND** the Editor has no upload control, never calls `onBusy`, adds no key handler (Tab moves on, Enter is a line break in the text area) and shows no horizontal scroll at 360 CSS px, in either language

#### Scenario: web-item-photo-answer/R1-S4 Choosing a number emits the payload as chosen, mounting emits nothing
- **GIVEN** the Editor over the payload `{"prompt": "Photograph it.", "maxPhotos": 1}` (a component test)
- **WHEN** nothing is changed, then the teacher types " now" at the end of the task and chooses "3" in the select
- **THEN** mounting calls `onChange` zero times; after each change `onChange` receives `{prompt, maxPhotos}` with the task as typed (never trimmed) and `maxPhotos` the number 3 (a JSON number, not the string "3")
- **AND** the two fields take the payload's values again only when it no longer matches what they emit (Discard, "Load saved version"), so the caret stays while the teacher types
- **AND** while the payload holds no integer from 1 to 5 (a stub payload; the backend never sends one) the select shows a leading empty option as chosen, and no option otherwise; it never shows a number the payload does not hold

#### Scenario: web-item-photo-answer/R1-S5 The check stops Save before any request and marks every wrong field at once
- **GIVEN** the Editor of a saved item with the task blank, and in later runs a valid task with the payload `maxPhotos` absent, `null`, 0, 6, 2.5, the string "3" and `true` (the last runs are a stub payload; the select cannot produce them), the UI language `en`, then `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first run no `PATCH` is sent, the Task field is marked (`aria-invalid="true"`, the danger border, `FieldError` under it, described by it, no `role="alert"`) with "Enter the task." («Введите задание.»), `REQUIRED` at `payload.prompt`, and focus is on the Task field
- **AND** the later runs return `REQUIRED` at `payload.maxPhotos` for the absent value and for `null` with "Choose the number of photos." («Выберите количество фотографий.»), `INVALID_FORMAT` for 0 and 6, and `INVALID_TYPE` for 2.5, "3" and `true`, the last two codes with "Choose a number of photos from 1 to 5." («Выберите количество фотографий от 1 до 5.»); the select is marked as the Task field is, and focus is on the topmost marked control
- **AND** the codes are those the backend reports (item-photo-answer R1-S4): a JSON integer outside 1 to 5 is `INVALID_FORMAT`, any other value that is not an integer is `INVALID_TYPE`; the client checks no length of the task (the backend's 20000 is the only check), the messages stay while the teacher types and are gone at the next Save, "Save" is enabled and never shows "Saving…" for a refused check

#### Scenario: web-item-photo-answer/R1-S6 A backend 400 is shown at the field of its path
- **GIVEN** the Editor of a saved item and the `PATCH` answered 400 `VALIDATION_FAILED` with `payload.prompt` `TOO_LONG` and `payload.maxPhotos` `INVALID_FORMAT`; in later runs `payload.prompt` `REQUIRED`, `payload.maxPhotos` `REQUIRED`, `payload.maxPhotos` `INVALID_TYPE`, `payload.prompt` `INVALID_TYPE`, and `payload` `UNKNOWN_FIELD` (a mocked 400 per run), in `en` and in `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the first run marks the Task field "The task is longer than 20,000 characters. Shorten it." («Задание длиннее 20 000 символов. Сократите его.») and the select "Choose a number of photos from 1 to 5." («Выберите количество фотографий от 1 до 5.»), the number through `Intl.NumberFormat` of the UI language and U+00A0 before «символов», focus on the Task field, no footer banner
- **AND** the later runs show "Enter the task.", "Choose the number of photos." for `REQUIRED` and the range message for `INVALID_TYPE` at the select, and the shared `fieldErrors.INVALID_TYPE` for the unreachable `payload.prompt` `INVALID_TYPE`
- **AND** the path `payload`, which no control shows, adds the footer banner "Some of the entered values are not valid." with focus on "Save" (web-content-items R7-S13), and a mixed case adds it to the marks (R7-S14)

#### Scenario: web-item-photo-answer/R1-S7 "How students see it" shows the View with a disabled "Take or choose a photo"
- **GIVEN** the Editor with the task "Photograph your notebook.", the number 3, and in a second run a blank task, at 80rem and wider, UI language `en`, and in a third run `ru` (a component test; the colour and size values are Playwright assertions)
- **WHEN** the preview delay has passed
- **THEN** the box shows the task through `Content` and one button "Take or choose a photo" («Сделать или выбрать фото») natively `disabled` with the disabled opacity, in its own width, in `--text-reading` on the sunken fill, `--space-group` apart, and nothing else: no counter, no tile and no second button
- **AND** the preview touches no `<input type="file">`, no `URL.createObjectURL`, no `prepareImage` and no `uploadMedia`, and a press on the disabled button does nothing
- **AND** a blank task shows the muted line `items.editor.preview.empty` alone, and the lesson preview page shows the same View with the same disabled button

#### Scenario: web-item-photo-answer/R1-S8 A new item is created, edited and saved against the real backend
- **GIVEN** a logged-in teacher with a lesson part, on `desktop-chromium`, `phone-chrome` and `phone-safari` (a Playwright test against the real backend)
- **WHEN** the teacher picks "Photo answer", edits the task, chooses 3 in "Number of photos", presses "Save", reloads, and then sets the task to 20001 characters and presses "Save"
- **THEN** the pick created the item at once with the starting task and the number 1 (web-content-items R2-S33), the first Save sends `{"prompt", "maxPhotos": 3}`, and after the reload the two fields hold the saved values
- **AND** the 20001-character task is refused by the real backend with `payload.prompt` `TOO_LONG`, the Task field shows its message and has the focus, and the typed task stays

### Requirement: R2 The student chooses photos with two buttons, sees one tile per photo, and removes photos

The View SHALL show the prompt, "Take a photo" (`capture="environment"`) and "Choose from device" (`multiple`), both `accept="image/*"`, a counter "Photos: n of max" and one tile per photo (a thumbnail, "Photo n" and its controls). It SHALL take only as many files as free slots, refuse a file that is not a JPEG, PNG or WebP, and remove a photo with "Remove photo". A tile control is absent or enabled and only the frame's `disabled` disables it; the pickers are also disabled at the limit.

#### Scenario: web-item-photo-answer/R2-S1 The empty View shows the prompt, the two pickers and the counter, and reports nothing at mount
- **GIVEN** the View inside the answer frame (a component test over `LessonItemView`) with the content `{"prompt": "Photograph your notebook.", "maxPhotos": 3}` and no stored answer, UI language `en`, and in a second run `ru`
- **WHEN** it is shown
- **THEN** it shows the prompt through `Content`, two secondary buttons with no icon, "Take a photo" («Сделать фото») and "Choose from device" («Выбрать с устройства»), the line "Photos: 0 of 3" («Фотографий: 0 из 3») in muted `--text-base` with `tabular-nums`, `tabindex="-1"` and no tile, and then the frame's "Send" as the one primary button
- **AND** "Take a photo" presses a hidden `<input type="file" accept="image/*" capture="environment">` with no `multiple`, "Choose from device" a hidden `<input type="file" accept="image/*" multiple>` with no `capture`, both buttons are native `<button type="button">` with no key handler that call `input.click()` in the click handler, and neither input is a Tab stop; neither `accept` lists `image/heic`
- **AND** mounting calls `onAnswer` zero times, so the frame's value stays `undefined`, and the buttons are enabled

#### Scenario: web-item-photo-answer/R2-S2 Choosing files adds one tile each, in the picked order, and resets the input
- **GIVEN** the View of R2-S1 with `maxPhotos` 3 and the fixture files `a.jpg`, `b.png` and `c.webp` (`setInputFiles` on the two inputs; no camera and no device picker is used, a Playwright test on the three projects and a component test)
- **WHEN** the student picks `a.jpg` and `b.png` through "Choose from device" in one pick, then `c.webp` through "Take a photo"
- **THEN** after the first pick two tiles stand in the order of the files, "Photo 1" and "Photo 2", and the counter reads "Photos: 2 of 3"; after the second the third tile "Photo 3" is added after them, and the counter reads "Photos: 3 of 3"
- **AND** after each pick the input's value is the empty string, so the same file can be picked again, and a pick whose dialog is cancelled (no `change` event) changes nothing and keeps the buttons enabled
- **AND** each tile starts in the state "preparing" of R2-S6 and the order of the tiles never changes while they prepare and upload (R3-S2)

#### Scenario: web-item-photo-answer/R2-S3 At the limit the pickers are disabled with the reason, and files past the limit are not added
- **GIVEN** the View with `maxPhotos` 3, one tile, and four fixture files (a component test, and Playwright on the three projects with `setInputFiles` of several files on the `multiple` input)
- **WHEN** the student picks the four files with "Choose from device"
- **THEN** the first two are added in the picked order, the third and fourth are not, the counter reads "Photos: 3 of 3", and the neutral note "2 photos were added. The other files did not fit." («Добавлено фото: 2. Остальные файлы не поместились.», `{{count}}` is the number added, plural: "1 photo was added. The other files did not fit.") is shown under the counter
- **AND** both pickers are natively disabled with the disabled opacity and `aria-describedby` the visible limit line "You added the most photos this item allows. Remove one to add another." («Вы добавили максимум фотографий для этого задания. Удалите одну, чтобы добавить другую.»), and focus is on the counter line (R2-S11)
- **AND** the note comes from an always-rendered neutral `StatusMessage` (its own status region is the announcer, no copy of it is made), and a pick that fits entirely shows no note and removes an earlier one
- **AND** after "Remove photo" the pickers are enabled again and the limit line is gone

#### Scenario: web-item-photo-answer/R2-S4 A file that is not a JPEG, PNG or WebP gets the unsupported-type message
- **GIVEN** the View and in separate runs a text file named `notes.jpg`, a GIF, a file `prepareImage` cannot decode (a truncated PNG) and a file `photo.heic` whose bytes are none of JPEG, PNG and WebP (`setInputFiles`; the bytes decide, never `File.type` or the extension), in `en` and in `ru`
- **WHEN** the student picks it with "Choose from device"
- **THEN** a tile is added in the state "failed (final)" of R2-S6 with a placeholder frame (the `tImage` icon) in place of a thumbnail, and the `FieldError` "This file cannot be read as a photo. Remove it and choose a JPEG, PNG or WebP file." («Файл не удалось прочитать как фотографию. Удалите его и выберите файл JPEG, PNG или WebP.») and the button "Remove photo" and no "Try again"
- **AND** a GIF is refused before `prepareImage` with the same message (the student upload refuses it as `MediaUpload` does), no request to `POST /api/student/media` is sent for any of these files, and the tile takes one slot of the counter until it is removed
- **AND** the camera, the iPhone's conversion of HEIC and the permission prompt are not tested here (live check items)

#### Scenario: web-item-photo-answer/R2-S5 "Remove photo" acts at once, renumbers the tiles and moves focus to the counter
- **GIVEN** the View with three tiles in the state "uploaded" (the second kept in a `FakeXhr` result), UI language `en`, in a second run `ru` (a component test; Playwright for the focus)
- **WHEN** the student presses "Remove photo 2 of 3" («Удалить фото 2 из 3»)
- **THEN** the tile is removed with no confirmation dialog, the third tile becomes "Photo 2" and its button "Remove photo 2 of 2", the counter reads "Photos: 2 of 3" and its line has the focus, and the object URL of the removed tile is revoked
- **AND** the visible text of each button is "Remove photo" (the start of its accessible name, so the name holds the visible label), the button is `secondary` (not muted), and nothing is deleted from the server: the file stays where it is until the media cleanup (no request is sent)
- **AND** the View calls `onAnswer({mediaIds: [first, third]})` in the shown order; removing the last tile calls `onAnswer(null)`; the live region says "Photo removed. 2 of 3 photos." («Фото удалено. Фотографий: 2 из 3.»)

#### Scenario: web-item-photo-answer/R2-S6 Each tile state shows exactly the controls of the state table
- **GIVEN** the state table of design.md "UI design" and a View with one tile in each state in turn: preparing, uploading, uploaded, failed (retryable: a network failure), failed (final: 413) and, in a last run, a stored photo (a component test with the stubs of R3; the frame's `disabled` false, then true)
- **WHEN** each tile is read
- **THEN** a preparing tile shows the placeholder frame, "Photo n", "Preparing photo n…" («Подготовка фото n…»), a bar at 0 percent and one enabled "Cancel: photo n" («Отмена: фото n»), with no "Remove photo" and no "Try again"
- **AND** an uploading tile shows the thumbnail, "Uploading photo n…" («Загрузка фото n…»), the bar with its percent and the same single enabled "Cancel: photo n"; an uploaded tile (a stored one too) shows the thumbnail, a `check` icon and "Uploaded" («Загружено») in muted text and one enabled "Remove photo n of m", with no "Cancel" and no "Try again"
- **AND** a retryable failed tile shows the thumbnail (it always has one: it failed after the photo was prepared), the `FieldError`, an enabled "Try again: photo n" («Повторить попытку: фото n») and an enabled "Remove photo n of m"; a final failed tile shows the same without "Try again"
- **AND** with the frame's `disabled` true the buttons "Remove photo" and "Try again" of every tile and both pickers are natively disabled, while "Cancel" stays enabled (R2-S9); no tile control is ever disabled for any other reason (the two pickers are also disabled at the limit and over it, R2-S3 and R2-S7), so a state never offers a control that another state or scenario disables

#### Scenario: web-item-photo-answer/R2-S7 A stored answer fills the list, and a stored answer over the limit blocks adding and sending
- **GIVEN** the View with the stored answer `{"mediaIds": ["0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70", "1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081"]}` and `maxPhotos` 3; in a second run `maxPhotos` 1 (the teacher lowered it after the answer); in a third run the answer `{"mediaIds": ["not-a-uuid", "0B8C0F43-6A56-4A39-9D0E-2A3C4D5E6F70"]}` (a component test over `LessonItemView`)
- **WHEN** the View is shown
- **THEN** in the first run two tiles "Photo 1" and "Photo 2" stand in the state "uploaded" with thumbnails whose `src` is `/api/media/<id>` (`loading="lazy"`), the counter reads "Photos: 2 of 3", the pickers are enabled, and `onAnswer` is not called at mount
- **AND** in the second run the pickers are natively disabled, a neutral note "The teacher lowered the number of photos. Remove 1 photo to send again." («Учитель уменьшил количество фотографий. Удалите 1 фото, чтобы отправить снова.») is shown from mount, "Remove photo" is enabled on both tiles, and pressing the frame's "Send" is stopped by `check` with `{0: ['TOO_MANY']}` and marks the first tile's "Remove photo" (R3-S6)
- **AND** in the third run an entry that is not a canonical lowercase UUID gives no tile, so the list is empty and the View is the empty View of R2-S1; the frame's value is still the stored `{mediaIds}` until the student acts on the list, so "Send" on the untouched View passes `check` and sends the stored ids as they are, hidden ones included (accepted: the backend validated them when they were stored, so only corrupt stored data can hold one)
- **AND** a stored photo whose image fails to load keeps its tile with the placeholder frame, the muted note "This photo could not be shown." («Не удалось показать это фото.»), an enabled "Remove photo", and does not block "Send" (its value is unchanged)

#### Scenario: web-item-photo-answer/R2-S8 Photos are prepared one at a time and keep the shown order
- **GIVEN** the View and `prepareImage` and `uploadMedia` stubbed so that the test settles each call (Vitest), five fixture files picked at once
- **WHEN** the test lets the preparation of photo 1 finish, then holds it, and lets later calls settle in a different order
- **THEN** `prepareImage` is called for photo 2 only after the call for photo 1 has settled (one at a time, so a phone's memory is not filled by five decodes), the upload of photo 1 may run while photo 2 prepares, and tiles waiting for their turn show "preparing"
- **AND** the tile order never changes and the value reported at the end is `{mediaIds}` in the shown order, whichever upload finished first
- **AND** a photo cancelled while it waits for its turn (its tile shows only "Cancel") is skipped by the queue, and the queue goes on with the next one

#### Scenario: web-item-photo-answer/R2-S9 While the frame's `PUT` runs the pickers and the tile buttons are disabled, and "Cancel" stays enabled
- **GIVEN** the View inside the answer frame (a component test over `LessonItemView`) with `disabled` true while a `PUT` is held, one uploading tile, one uploaded tile and one failed tile, and in a second run `disabled` false
- **WHEN** the student presses each button and presses Enter on it
- **THEN** every button has `type="button"` and a press submits no form and sends no `PUT`
- **AND** while `disabled` is true "Take a photo", "Choose from device", "Remove photo" and "Try again" are natively disabled with the disabled opacity, "Cancel" of the uploading tile stays enabled, and the thumbnails stay at full opacity; nothing moves focus to `<body>`

#### Scenario: web-item-photo-answer/R2-S10 Uploads are aborted, object URLs revoked and `onAnswer` never called after the unmount
- **GIVEN** the View with `URL.createObjectURL` and `revokeObjectURL` stubs, a `FakeXhr` and `prepareImage` held by the test (a component test), with `maxPhotos` 5 and four tiles: one stored, one preparing, one uploading and one uploaded, and a stored answer of one photo so that the frame's "Answer again" is shown (a Playwright run for the remount)
- **WHEN** the View is unmounted (the frame's "Answer again" remounts it), and in other runs the tile is removed and "Cancel" is pressed
- **THEN** a running upload is aborted through its `AbortSignal` (the rejection is the abort reason, not an error), a preparation that settles after the unmount starts no upload, a late success calls no `onAnswer`, so the frame's value is never set to a file chosen in a View that is gone
- **AND** every object URL created is revoked exactly once, on the removal, the cancel and the unmount, and none is created twice for one photo (the effect that makes it runs once per photo, also under React StrictMode)
- **AND** after "Answer again" the new View is the empty View of R2-S1 with the value `undefined`

#### Scenario: web-item-photo-answer/R2-S11 Focus goes to a named control after each action, never to `<body>`
- **GIVEN** the View with two free slots, in a Playwright run on `desktop-chromium` with the keyboard (and a component test for the rest)
- **WHEN** the student picks one photo through "Choose from device", picks a photo that fills the last slot, removes a tile, cancels a busy tile, presses "Try again" on a failed tile, and a tile changes state by itself (P1 to P2, P1 to P5, P2 to P3, P2 to P4 or P2 to P5) while focus is on that tile's "Cancel"
- **THEN** after a pick that leaves a slot free focus stays on the picker button that was used, and nothing moves when the native dialog is cancelled; after the pick that fills the last slot (the pickers become disabled) focus goes to the counter line "Photos: n of max" (`tabindex="-1"`)
- **AND** after "Remove photo" and after "Cancel" (the tile disappears) focus goes to the counter line, not to the next tile's button, so a double Enter cannot remove two photos
- **AND** "Try again" puts the focus on that tile's "Cancel" (the button is replaced), and the "Cancel" of a tile (the retry's is the same "Cancel") that holds focus, or focus on `<body>`, moves by one rule per transition when its tile changes state by itself or by the retry ending: P1 to P2 (preparation done, upload starts) keeps focus on that tile's "Cancel"; P1 to P5 (preparation failed, final) goes to its "Remove photo"; P2 to P3 (uploaded) goes to its "Remove photo"; P2 to P4 (retryable failure) goes to its "Try again"; P2 to P5 (final failure) goes to its "Remove photo"; focus elsewhere is left alone, and an end with focus elsewhere moves nothing; when focus is on `<body>` and several tiles end in the same turn, the first tile that ended in shown order takes focus by the same rule; a P1 to P2 move is not an end: it keeps focus on that tile's "Cancel" when focus is there, moves nothing when focus is on `<body>` or elsewhere, and does not count for "the first tile that ended in shown order"
- **AND** `document.activeElement` is never `<body>` after any of these actions

#### Scenario: web-item-photo-answer/R2-S12 Every state fits 360 CSS px in both languages, the tiles are two per row and everything works by keyboard
- **GIVEN** the lesson page at 360 CSS px, in `en` and in `ru`, on `desktop-chromium`, `phone-chrome` and `phone-safari`, with a held upload, tiles in every state of R2-S6 and the limit reached (a Playwright test; the grid formula is also asserted at 320 CSS px)
- **WHEN** the View is brought to each state and the student uses only Tab, Shift+Tab, Enter and Space
- **THEN** the page has no horizontal scroll, the two pickers wrap or sit side by side inside the viewport, the tiles are exactly two per row at 360 CSS px (and at 320) and three per row in the 40rem reading column, each tile's controls inside its tile, the long Russian texts («Повторить попытку», «Удалить фото») wrap between words and grow the tile downward, and the touch height of every button is at least `--control-height`
- **AND** the Tab order is "Take a photo", "Choose from device", then each tile in order ("Cancel"; or "Try again" then "Remove photo"; or "Remove photo"), then the frame's "Send" (none after a right answer, web-student-content R4-S21), then the links of "Sent photos" when the item shows them (R4-S1), then the frame's "Answer again" when the item shows one (web-student-content R8-S1), the counter line being a script target and no tab stop, and the focus ring is shown
- **AND** the grid is a `<ul>` named by the counter (`aria-labelledby`) with one `<li>` per tile, the thumbnail `alt=""` because the visible "Photo n" names it, and the layout stays steady while tiles change state (the thumbnail frame is a fixed 4:3, so a loaded image moves nothing)

#### Scenario: web-item-photo-answer/R2-S13 A thumbnail is a fixed 4:3 frame fed by an object URL or by the stored file
- **GIVEN** the View with a fresh photo, a stored photo and a stored photo whose image fails to load (a component test with the stubs of R2-S10; the pixel values are Playwright assertions)
- **WHEN** the tiles are shown
- **THEN** each thumbnail sits in the same local frame (`aspect-ratio` 4 / 3, `--color-surface-sunken` with a `--color-divider` edge, `--radius`, `object-fit: contain`, width from `--thumbnail-width` and the grid), the `tImage` placeholder icon behind the transparent `<img>` while it loads, so a loaded image changes no layout
- **AND** a fresh photo's `<img>` takes the object URL of the prepared blob, made once per photo and revoked on removal and unmount, a stored one `/api/media/<id>` with `loading="lazy"` and `decoding="async"`, and the frame is the same one `AnswerResult` uses (R4-S2); no `blob:` URL is made for a stored photo, and the page's CSP (`img-src 'self' blob:`) is unchanged

#### Scenario: web-item-photo-answer/R2-S14 A View with no usable `maxPhotos` offers no pickers, and two items on a page are independent
- **GIVEN** the View over the content `{"prompt": "Photograph it."}` (the backend always sends a limit; `project` drops an unusable one, R1-S2), and a lesson page with two Photo answer items (a component test, and Playwright on `desktop-chromium` for the second)
- **WHEN** the first View is shown, and the student picks a photo in the first item of the page and then in the second
- **THEN** the first View shows the prompt, no counter and no tile, and both pickers natively disabled (nothing can be added); the frame's "Send" stays enabled, a press is stopped by `check` with `REQUIRED` and, since no control can be marked, ends with the frame's generic banner (web-student-content R4-S17)
- **AND** in the two-item page each item has its own list, counter, uploads and value: a pick, a removal or a failure in one never changes the other, and no coordination is built between them (a second browser tab is not handled)

### Requirement: R3 Photos upload as they are chosen, errors stand at their photo, and the answer is sent by the frame's "Send"

Each chosen photo SHALL be resized by `prepareImage` and uploaded at once with `uploadMedia` to `/api/student/media`, with its progress, "Cancel" and, after a failure, "Try again"; uploaded photos are kept when another fails. When every photo has uploaded the View SHALL call `onAnswer({mediaIds})` in the shown order; `answerBody` sends `{mediaIds}`, `check` stops a send with no photo or a pending one, and errors show at the photo.

#### Scenario: web-item-photo-answer/R3-S1 A chosen photo is prepared, then uploaded with progress, as the prepared blob
- **GIVEN** one fixture JPEG with an Exif segment, `maxPhotos` 3, in a component test with `prepareImage` and a `FakeXhr` held by the test, and in a Playwright run on the three projects against the real backend
- **WHEN** the student picks it and the test lets the preparation finish and the request report 40 percent, then finish with 201
- **THEN** the tile shows "Preparing photo 1…" with the bar at 0 percent, then the thumbnail of the prepared blob with "Uploading photo 1…" and the bar at 40 percent with the text "40%" in `tabular-nums` (the text is `aria-hidden`; the native `<progress>` is named "Upload progress: photo 1" («Ход загрузки: фото 1»)), then the `check` icon and "Uploaded"
- **AND** exactly one multipart `POST` to `/api/student/media` with the part `file` and the CSRF header is sent for the photo, its body is the output of `prepareImage` (longest side at most 2048, quality 0.85, no Exif segment; the real run reads the stored file back through `GET /api/media/{id}` and finds no Exif), never the original file
- **AND** a progress percent is never announced, and the camera and the real photo of a phone are live check items

#### Scenario: web-item-photo-answer/R3-S2 The value reported to the frame is a function of the list
- **GIVEN** the View inside the answer frame with `maxPhotos` 3 and no stored answer, `prepareImage` and uploads held by the test (a component test over `LessonItemView`)
- **WHEN** the student picks two photos, the second uploads before the first, then the first uploads; then the student removes one tile; then removes the last; then picks one that fails
- **THEN** mounting reports nothing; each change of the list reports `onAnswer({pending: true})` while any tile is not "uploaded" (preparing, uploading, failed retryable or final), `onAnswer({mediaIds: [id of photo 1, id of photo 2]})` in the shown order once both are uploaded, `onAnswer({mediaIds: [id of the rest]})` after the removal, `onAnswer(null)` after the last removal and `onAnswer({pending: true})` for the failed one
- **AND** `answerBody` of a value returns `{mediaIds}` only; it is never called with `{pending: true}`, because `check` stops that send (R3-S6)
- **AND** a stored photo whose image does not load counts as uploaded, so the value is unchanged by that failure

#### Scenario: web-item-photo-answer/R3-S3 "Cancel" aborts a busy photo and removes its tile
- **GIVEN** an uploading tile "Photo 1" and a preparing tile "Photo 2" (R3-S1), UI language `en` and in a second run `ru`
- **WHEN** the student presses "Cancel: photo 1" on the uploading tile and then, the other tile being renumbered "Photo 1", "Cancel: photo 1" again
- **THEN** the request is aborted through its `AbortSignal` (the rejection is the abort reason, not an error, and no message is shown), each tile disappears with its object URL revoked, the counter drops and its line has the focus, and a preparation in progress is not continued into an upload
- **AND** no request is sent to delete the file the aborted upload may have stored: it stays in the student's quota until the backend's cleanup, and no screen says it was deleted
- **AND** the live region says "Photo removed. 1 of 3 photos." (R3-S10) and the value follows R3-S2

#### Scenario: web-item-photo-answer/R3-S4 Each upload error shows its message and the fix at its tile, and the other photos stay
- **GIVEN** three photos, the first two uploaded and the third answered, in separate runs, with a network failure, 500, 413 `FILE_TOO_LARGE` with `limitBytes` 10485760, 413 with no `limitBytes`, 409 `MEDIA_QUOTA_EXCEEDED`, 415 and 404 (Vitest with `FakeXhr`; Playwright with `page.route` for the network failure, 413, 409 and 415), in `en` and in `ru`
- **WHEN** the response arrives
- **THEN** the third tile shows its thumbnail and under the status line a `FieldError` (alert icon, `--text-small`, danger text, no `role`): network "The connection was lost. The photo was not uploaded. Press “Try again”." («Соединение потеряно. Фото не загружено. Нажмите «Повторить попытку».»), other status (500, 404) "The photo could not be uploaded. Press “Try again”." («Не удалось загрузить фото. Нажмите «Повторить попытку».»), 413 "This photo is larger than 10 MB. Remove it and choose a smaller one." (with no limit "This photo is too large. Remove it and choose a smaller one."; «Фотография больше 10 МБ. Удалите её и выберите меньшую.»), 409 "There is no space left for your answer files. Tell your teacher." («Для файлов ответов не осталось места. Сообщите учителю.»), 415 the unsupported message of R2-S4
- **AND** the network failure, the 500 and the 404 are "failed (retryable)" and show "Try again: photo 3" and "Remove photo 3 of 3"; 413, 409 and 415 are "failed (final)" and show "Remove photo 3 of 3" only (a retry cannot help), so the message offers only the fix that applies and never a second "Try again"
- **AND** the first two tiles stay "uploaded" and kept, the value is `{pending: true}`, the live region says "Photo 3 was not uploaded." («Фото 3 не загружено.»), no client size constant exists and the server's `limitBytes` is the only number shown

#### Scenario: web-item-photo-answer/R3-S5 "Try again" retries one photo and the list completes in the shown order
- **GIVEN** three photos, the second failed with a network error and the third still uploading, then the second retried (a component test with `FakeXhr`; Playwright on `desktop-chromium` for the focus)
- **WHEN** the student presses "Try again: photo 2" and the retry succeeds, in a second run fails again
- **THEN** only photo 2 is uploaded again: the retry sends the prepared blob the tile kept (`prepareImage` is not called again and the preparation queue is not used), and the other photos' requests are not repeated; its tile shows "Uploading photo 2…" with the bar at 0 percent and then the progress, with "Cancel: photo 2" focused (the retry button is replaced); the error and the retry button are gone while it runs
- **AND** after a success the tile is "uploaded" with focus on its "Remove photo 2 of 3" when focus was still on "Cancel" or `<body>`, and when all three are uploaded the View reports `{mediaIds}` in the shown order (photo 3 may have finished earlier); after a second failure the tile shows the error again with focus on its "Try again"
- **AND** a retry never uploads a different file than the one chosen (the kept prepared blob), and the other tiles' controls do not change

#### Scenario: web-item-photo-answer/R3-S6 Send with no photo, a pending photo, a failed photo or too many photos is stopped and marks a control
- **GIVEN** the View inside the answer frame, in separate runs (a) to (g): (a) an empty list (a stored answer absent), (b) one uploading tile, (c) a failed (final) tile followed by a failed (retryable) one, (d) a failed (retryable) tile only, (e) a failed (final) tile and an uploading tile, (f) a failed (final) tile only, (g) a stored answer of two photos with `maxPhotos` 1 (a component test over `LessonItemView`; Playwright on `desktop-chromium` with Enter on "Send" for the focus ring)
- **WHEN** the student presses the frame's "Send"
- **THEN** no `PUT` is sent and the View shows its message under the grid and marks one control `aria-invalid="true"` with `aria-describedby` for the message, and the frame moves focus to it: run (a) `check` returns `{0: ['REQUIRED']}`, "Add at least one photo, then send." («Добавьте хотя бы одну фотографию и отправьте ответ.») and the mark is on "Take a photo"
- **AND** run (b) (only busy tiles) returns `{0: ['NOT_ATTACHED']}`, "Wait until every photo is uploaded, then send." («Дождитесь загрузки всех фотографий и отправьте ответ.») and the mark is on the first busy tile's "Cancel: photo n"
- **AND** every run with a failed tile, (c) to (f), returns `{0: ['NOT_ATTACHED']}` and the mark is on the control of the first failed tile in the shown order: its "Try again: photo n" when it is retryable and its "Remove photo n of m" when it is final, so in run (e) (a failed tile and an uploading one) the mark is on the failed tile, the message and the mark naming the same problem
- **AND** the message of the failed runs is chosen by the presence of a retryable failed tile in the list: runs (c) and (d) show "Some photos were not uploaded. Try again or remove them, then send." («Не все фотографии загружены. Повторите попытку или удалите их и отправьте ответ.»), runs (e) and (f), where every failed tile is final and no "Try again" exists, show "Some photos cannot be uploaded. Remove them, then send." («Некоторые фотографии не удалось загрузить. Удалите их и отправьте ответ.»), so the message never names an action the list does not offer
- **AND** run (g) returns `{0: ['TOO_MANY']}`, shows the over-limit note of R2-S7 and marks the first tile's "Remove photo 1 of 2"; the backend's `TOO_LONG` is never needed
- **AND** the View reads from `errors` only the codes at index 0 `REQUIRED`, `NOT_ATTACHED` and `TOO_MANY` and at any index `INVALID_FORMAT` (R3-S9); every other code at any index is ignored and marks nothing
- **AND** a mark and its message come from one `errors` object the frame hands over: the View applies each object once, in the render that receives it (so `aria-invalid` is present when the frame looks for it), and they leave at the student's next action on the list (pick, remove, cancel, try again), after which the same held object is never applied again; `check` returns nothing for a list of 1 to `maxPhotos` uploaded photos, so one `PUT` is sent

#### Scenario: web-item-photo-answer/R3-S7 Send sends the `mediaIds` in the shown order, and the View stays true after the 200
- **GIVEN** a logged-in student with a lesson holding a Photo answer item with `maxPhotos` 3, two fixture photos chosen and uploaded, a real backend on the three projects (Playwright)
- **WHEN** the student presses the frame's "Send"
- **THEN** one `PUT` is sent whose body is exactly `{"mediaIds": ["<id of photo 1>", "<id of photo 2>"]}`, the answer is stored `unchecked`, and the frame shows the result line "Waiting for the teacher" («Ждёт проверки учителем») with the `clock` icon and the sent photos of R4-S1; the View draws no result line of its own
- **AND** after the 200 the View is unchanged (the same two tiles in the state "uploaded", the counter, the pickers, and no note that has become false: it has no "unsent changes" note), so the page shows the photos twice (the View's list and the frame's "Sent photos"), which is accepted until the frame can tell the View that a send happened
- **AND** a failed `PUT` (a second run answers 500) shows the frame's banner and a retry sends the same `mediaIds` with no new upload

#### Scenario: web-item-photo-answer/R3-S8 A re-send replaces the whole set
- **GIVEN** a student who sent the photos A and B (R3-S7) and reloaded the lesson page, against the real backend on `desktop-chromium` (Playwright)
- **WHEN** the student sees the list, presses "Remove photo 1 of 2" (A), picks a new photo C, waits for "Uploaded" and presses "Send"; and in a second run presses the frame's "Answer again"
- **THEN** after the reload the View shows two tiles "uploaded" (A and B, from the stored answer) and the frame shows "Sent photos" with two links; after the removal and the new photo the `PUT` body is exactly `{"mediaIds": ["<B>", "<C>"]}` (the kept photo first, the new one after it), is accepted, and after another reload the page shows B and C only
- **AND** the removal of A from the server and the freeing of its quota are the backend's (item-photo-answer R2), not asserted here
- **AND** in the second run "Answer again" returns the View to the empty View of R2-S1 with no stored tile

#### Scenario: web-item-photo-answer/R3-S9 A 400 at `mediaIds[i]` marks photo i and offers "Remove photo"
- **GIVEN** a list of three uploaded photos inside the answer frame and the `PUT` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "mediaIds[1]", "code": "INVALID_FORMAT"}]` (by `page.route` in Playwright, and in a component test over `LessonItemView`); in a second run `mediaIds[5]`; in a third run `mediaIds[0]` `TOO_LONG` and `mediaIds[2]` `REQUIRED`
- **WHEN** the student presses "Send"
- **THEN** the frame passes `errors` `{1: ["INVALID_FORMAT"]}` to the View (web-student-content R4-S20), tile 2 becomes "failed (final)" in the same render that receives it, with the `FieldError` "This photo is no longer valid. Remove it and add it again." («Это фото больше не подходит. Удалите его и добавьте снова.»), its "Remove photo 2 of 3" is marked `aria-invalid="true"` and focused by the frame, there is no "Try again", no banner is shown, and the value is `{pending: true}`
- **AND** the rejection is bound to that tile (the one shown at index 1 when the `errors` object arrived) and applied once: the frame keeps the object until the next send, and after "Remove photo 2 of 3" the old third photo, now at index 1, is not marked and stays "uploaded", the value is `{mediaIds: [first, third]}`, the next "Send" sends them and is accepted by the backend, and a photo picked and uploaded after the removal takes a free slot as any other and is not marked either
- **AND** in the second run an index past the three tiles draws nothing, so the frame's generic banner "The answer could not be sent. Try again." is shown (web-student-content R4-S17); in the third run codes the View does not read (`TOO_LONG` at index 0, `REQUIRED` at index 2 as a backend answer) mark no tile and the same generic banner is shown

#### Scenario: web-item-photo-answer/R3-S10 Polite announcements go through one live region, and the extra-files note through its own status
- **GIVEN** the View with `maxPhotos` 3 and no stored answer, an always-rendered `LiveStatus` (polite, visually hidden), a `MutationObserver` on it, and the neutral `StatusMessage` of R2-S3 (component tests)
- **WHEN** the student picks two photos and they upload, picks a third that fails (the limit is reached), removes the failed tile, picks another that uploads, and removes it again, so the same removal text is written twice
- **THEN** the region's log is exactly, in this order: "2 photos added." («Добавлено фото: 2.»), "All photos are uploaded." («Все фотографии загружены.»), "1 photo added.", "Photo limit reached." («Достигнут лимит фотографий.»), "Photo 3 was not uploaded.", "Photo removed. 2 of 3 photos.", "1 photo added.", "Photo limit reached.", "All photos are uploaded.", "Photo removed. 2 of 3 photos."
- **AND** "All photos are uploaded." is written when no tile is busy, none is failed or rejected, at least one tile exists and the previous render had a busy tile, so it is never written at mount or for a stored answer, never after the third photo failed and never after a removal alone; each text is set to the empty string and written in a later task, each in its own task and each step only after the step before it is rendered, also when a render is slow, so the observer sees the clear and a repeated text is announced again
- **AND** in a component test with `maxPhotos` 2, where the student picks two files and the renders are held until all timers due have run, the region's log is still "2 photos added.", the empty string, "Photo limit reached."
- **AND** the progress percent is never announced, the tiles carry no `aria-live`, the `FieldError`s have no role (focus does not go to them), and the extra-files note and the limit line are the only visible notes, the first an always-rendered neutral `StatusMessage`

#### Scenario: web-item-photo-answer/R3-S11 The tiles, the errors and the notes fit 360 CSS px in both languages
- **GIVEN** the lesson page at 360 CSS px, in `en` and in `ru`, on `desktop-chromium`, `phone-chrome` and `phone-safari`, with one tile in each state, each error of R3-S4, the extra-files note and the over-limit note (Playwright, requests routed and held)
- **WHEN** the student reaches each state
- **THEN** the page has no horizontal scroll, every tile is inside the viewport with two tiles per row, the `FieldError`, the progress row and the buttons wrap inside the tile, and nothing is clipped or truncated
- **AND** every control is reachable and operable by keyboard with the focus ring shown

#### Scenario: web-item-photo-answer/R3-S12 The strings of the type exist in English and Russian
- **GIVEN** `en.json`, `ru.json` and the copy table of design.md "Copy" (a unit test)
- **WHEN** every key under `items.photoAnswer.*` and `items.placeholder.photo-answer` is read in each language
- **THEN** each key is present in both bundles with a non-empty text, every message ends with a full stop (the labels and buttons excepted), the Russian plural keys have the forms `one`, `few`, `many` and `other`, the Russian texts use «» quotes and U+00A0 between a number and its unit, and the quoted button names are taken from `ui.tryAgain`, so they never drift
- **AND** the reused keys (`media.upload.cancel`, `ui.tryAgain`, `items.editor.preview.empty`, `studentLesson.result.unchecked`) are not copied

### Requirement: R4 A stored answer shows its photos as thumbnails that open full size, for the student after a reload and for the teacher

The type's `AnswerResult` SHALL show the stored `{mediaIds}` as a group "Sent photos": one thumbnail per canonical id, each a link to `GET /api/media/{id}` that opens in a new tab, and nothing for any other answer. It and its viewer depend on their props only and are exported for the pages of milestone 03. The student's page shows it after a reload, the teacher's results page mounts it through `AnswerResultItem`. The result is always `unchecked`.

#### Scenario: web-item-photo-answer/R4-S1 `AnswerResult` shows stored photos as thumbnail links and nothing else
- **GIVEN** the entry's `AnswerResult` mounted alone, with no frame, router or student context (a component test), with the answers `{"mediaIds": ["0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70", "1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081"]}`, `{"mediaIds": []}`, `{"mediaIds": ["../x", "0B8C0F43-6A56-4A39-9D0E-2A3C4D5E6F70", 5]}`, `{"mediaIds": ["0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70", "nope"]}`, `{"mediaId": "0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70"}`, `null`, `"text"` and `[]`
- **WHEN** it is rendered with each, with `marks` and `acceptedAnswers` `null` and `lang` `en`, and in a second run `ru`
- **THEN** the first answer gives a `role="group"` named by the visible label "Sent photos" («Отправленные фотографии») (600) over a `<ul>` of two `<li>`, each `<a href="/api/media/<id>" target="_blank" rel="noopener noreferrer">` holding the thumbnail (`alt=""`, `loading="lazy"`) and the caption "Photo 1" and "Photo 2" in `--text-small` muted, each link named "Photo 1 of 2: open full size (opens in a new tab)" («Фото 1 из 2: открыть в полном размере (откроется в новой вкладке)»), a name that starts with its visible caption, and no result line, mark or comment of its own
- **AND** the fourth answer shows one link for the canonical id and none for "nope" (the caption and the "n of m" of the link name count the shown links), and the third and the empty ones render nothing (`null`) because no canonical id is left, as do `{"mediaId": …}`, `null`, a string and an array, and nothing throws and no file name is shown anywhere
- **AND** the component and the thumbnail viewer it is made of (a component taking the ids and nothing else) are exported from the type's module, so the teacher's results page (#495) and the answer-checking pages of milestone 03 (#481) mount them with only these props, and neither draws a dialog or a lightbox

#### Scenario: web-item-photo-answer/R4-S2 The viewer keeps its frame when an image fails, and the link still opens
- **GIVEN** the viewer over two ids, the first image answered by a failing `GET` (a stub), a component test, and a Playwright run for the layout
- **WHEN** the images load and the first fails
- **THEN** every thumbnail sits in the 4:3 frame of R2-S13 with the `tImage` placeholder behind it, the failed one keeps the placeholder with no banner and no button, and its link still opens `/api/media/<id>`
- **AND** the tile widths follow the container (`auto-fill`), so the same viewer works under the lesson column and on the teacher's page, two per row at 360 CSS px

#### Scenario: web-item-photo-answer/R4-S3 After a send and a reload the student sees the sent photos and may send new ones
- **GIVEN** a student who sent two photos (R3-S7), against the real backend on the three projects (Playwright)
- **WHEN** the student reloads the lesson page and opens the first link
- **THEN** the item shows the View with two tiles "uploaded", and under it the frame's result: the line "Waiting for the teacher" with `clock`, then the group "Sent photos" with two thumbnail links whose `href` is `/api/media/<id>`; the link opens in a new tab (a popup) whose request is answered 200 with an inline image (`Content-Disposition: inline`)
- **AND** pressing "Send" on the stored list sends the same `mediaIds` and is accepted, and the replacement of R3-S8 shows one set after the next reload
- **AND** the thumbnails of the viewer load lazily (`loading="lazy"`)

#### Scenario: web-item-photo-answer/R4-S4 The teacher's results page shows the student's photos
- **GIVEN** a teacher viewing the results of a student who sent a Photo answer, with the answers response mocked in a component test of `AnswerResultItem` and `StudentResultsPage`, and against the real backend on `desktop-chromium` (Playwright), in `ru`
- **WHEN** the results page is shown
- **THEN** the item is an `h2` (the snapshot title, else "Photo answer" / «Ответ фотографией»), the result line "Waiting for the teacher", and under them the group «Отправленные фотографии» with the thumbnails of R4-S1, in the teacher's course language; the teacher's request for each file is answered 200
- **AND** an answer that is not `{mediaIds}` with a canonical id leaves the heading and the result line only, and a failing `AnswerResult` leaves them too (the item boundary), as web-course-students R6 says
- **AND** the page, `AnswerResultItem` and their requests are unchanged by this change: the type is mounted by being registered

#### Scenario: web-item-photo-answer/R4-S5 The result of a Photo answer item is always "Waiting for the teacher"
- **GIVEN** the answer frame over a Photo answer item and a stored entry `{result: "unchecked", answer: {mediaIds}, submittedAt, itemChanged: false}` (a component test), and in a second run the same with `itemChanged: true`, and in a third a stored answer of two photos with `itemChanged: true` and the teacher having lowered `maxPhotos` to 1
- **WHEN** the lesson page is shown
- **THEN** the frame shows the result line "Waiting for the teacher" (`clock`, neutral, icon and word) and the "Sent photos" of R4-S1, and no "right" or "not quite" line is ever shown for this type
- **AND** with `itemChanged` the frame shows its own "item changed" status and the result line and draws no `AnswerResult`, while the View shows the stored tiles and, in the third run, the over-limit note, the disabled pickers and "Remove photo" (R2-S7)

#### Scenario: web-item-photo-answer/R4-S6 The result view fits 360 CSS px in both languages
- **GIVEN** the lesson page at 360 CSS px, in `en` and in `ru`, with a stored answer of five photos, and the teacher's results page at 360 CSS px (Playwright on `desktop-chromium`, `phone-chrome` and `phone-safari`)
- **WHEN** the pages are shown
- **THEN** the thumbnails are two per row, the label and the captions wrap between words, and neither page has a horizontal scroll
- **AND** every link is reachable by Tab and opened by Enter, with the global focus ring shown and not clipped
