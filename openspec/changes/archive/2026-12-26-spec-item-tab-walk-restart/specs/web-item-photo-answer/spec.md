## MODIFIED Requirements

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
