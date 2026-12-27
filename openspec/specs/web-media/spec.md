# web-media Specification

## Purpose

The browser upload control for images and audio that item editors build on: one file
picked, pasted or dropped, images prepared in the browser (`prepareImage`), the upload
with progress and cancel (`uploadMedia`), and the translated errors and limits.

## Requirements

### Requirement: R1 Pick, paste and drop

The upload control (options `kind` image or audio, `endpoint` teacher or student, `pageWidePaste`, `label`; callbacks `onUploaded`, `onBusyChange`) SHALL take one file from a "Choose file" button that opens a native file input, from a drop on its zone and, for images, from a paste, all three alike. It SHALL show the allowed formats and the size limit as text.

#### Scenario: web-media/R1-S1 Choose file opens the picker with the right accept list
- **GIVEN** the control of kind `image`, then of kind `audio`, on the teacher endpoint; the limits request returns the types `image/jpeg, image/png, image/webp, image/gif` and `audio/mpeg, audio/mp4` (a browser test)
- **WHEN** the person presses "Choose file" with the mouse, and then with Enter and with Space from the keyboard
- **THEN** each press opens the file picker of one hidden `<input type="file">` without `multiple`
- **AND** its `accept` is the types of the limits answer plus `.jpg,.jpeg,.png,.webp,.gif` for an image and plus `.mp3,.m4a` for audio
- **AND** while the limits request is running and after it failed, `accept` is the constants `image/jpeg,image/png,image/webp,image/gif` plus the image extensions, or `audio/mpeg,audio/mp4,audio/x-m4a` plus the audio extensions
- **AND** "Choose file" is the only tab stop of the control while it is idle

#### Scenario: web-media/R1-S2 A picked file is taken like a dropped or pasted one
- **GIVEN** the image control on the teacher endpoint with a fake upload that holds the request (a browser test)
- **WHEN** a PNG is picked through the input, in a second run dropped on the zone, in a third pasted
- **THEN** the control shows the same file name and progress state each time and sends the same request

#### Scenario: web-media/R1-S3 A file dragged over the zone shows the highlighted state
- **GIVEN** the image control, then the audio control, idle (a browser test)
- **WHEN** a drag that holds files enters the zone and moves over the "Choose file" button inside it, then leaves; in a second run a drag that holds only text enters it
- **THEN** the zone shows the drag-over state (a 2 px solid accent edge and a changed fill, no change of its size or of the text position) from the first enter until the drag leaves the zone or ends in a drop, with no flicker over the button
- **AND** a drag that holds only text shows no highlight

#### Scenario: web-media/R1-S4 A drop is taken inside the zone only
- **GIVEN** the image control idle, and a page with text outside the zone (a browser test)
- **WHEN** a file is dropped on the zone, and in a second run on the page outside the zone
- **THEN** the zone's `dragover` and `drop` events are always default-prevented (also when the drag holds no file, web-media/R1-S6) and the file is taken
- **AND** the same events outside the zone are not default-prevented by the control, so the browser keeps its behaviour
- **AND** a drop on the audio zone is taken the same way

#### Scenario: web-media/R1-S5 Several files give the first and a notice
- **GIVEN** the image control, and in a second run the audio control, idle (a browser test)
- **WHEN** three files are dropped on the zone, and in a second run a clipboard with three image files is pasted into the image control
- **THEN** only the first file is taken and a neutral status "Only one file at a time; the first was used." shows under the file row until the next pick, in `en` and in `ru`

#### Scenario: web-media/R1-S6 A drop or paste with no file is ignored
- **GIVEN** the image control idle (a browser test)
- **WHEN** text is dropped on the zone, a link is dropped on it, and text is pasted into it
- **THEN** no upload starts, no message shows, and nothing changes in the control
- **AND** the `dragover` and `drop` events of the text and the link are default-prevented, so the browser does not leave the page
- **AND** the paste is not default-prevented

#### Scenario: web-media/R1-S7 An image pasted into the control is taken
- **GIVEN** the image control with focus on "Choose file", then after a click on the empty part of the zone (the zone has `tabindex="-1"`, so the click puts focus in it), and the control of kind `audio` (a browser test)
- **WHEN** a `paste` event carries a clipboard with a text and a PNG file named `image.png`, with a PNG file with an empty name, with a PNG file with no type and a `.png` name, and in a second run only text
- **THEN** for the image control the first image file is taken, a file without a useful name is called `screenshot.png`, and the paste is default-prevented only when a file was taken and the event target is not an input, a textarea or an editable element
- **AND** a paste of text only, or of a clipboard whose only files are not images (a PDF), is not prevented and starts nothing
- **AND** the audio control takes no paste, shows no paste text, and its zone has no `tabindex`

#### Scenario: web-media/R1-S8 A page-wide paste works only when the host asks for it
- **GIVEN** a page with the image control with `pageWidePaste`, a second image control without it, and a text input and an editable element on the page (a browser test)
- **WHEN** a PNG is pasted with focus on `<body>`, on a link, in the text input, and in the editable element
- **THEN** the control with `pageWidePaste` takes the file when focus is on `<body>` or the link, and takes nothing and does not prevent the paste when the target is the input or the editable element
- **AND** the control without `pageWidePaste` takes a paste only when focus is inside it
- **AND** two controls on one page never both take the same paste

#### Scenario: web-media/R1-S9 The formats and the size limit are shown as text
- **GIVEN** the teacher endpoint with a limits answer of image 10 MB and audio 30 MB, UI language `en`, then `ru` (a component test)
- **WHEN** the control is shown while the limits request runs, after it answers, after it fails, and on the student endpoint
- **THEN** with the answer the image control reads "JPEG, PNG, WebP or GIF, up to 10 MB." and the audio control "MP3 or M4A, up to 30 MB."; in `ru` the size is "до 10 МБ" with a no-break space between the number and the unit
- **AND** while loading, after a failure and on the student endpoint the text names the formats only (on the student endpoint its own lists, web-media/R1-S14), with no size, no banner and no reserved space, and the student endpoint sends no limits request

#### Scenario: web-media/R1-S10 The control has a visible label and one group name
- **GIVEN** the control of each kind, with and without a `label` option (a component test)
- **WHEN** it is shown
- **THEN** it shows its own visible label "Image file" or "Audio file" (`ru` "Файл изображения" or "Аудиофайл"), or the label the host passes, and the control is one group named by that label

#### Scenario: web-media/R1-S11 The control fits 360 px
- **GIVEN** the image control with a long error, a file name of 80 characters and a Russian UI at a viewport of 360 px (a browser test on `phone-chrome` and `phone-safari`)
- **WHEN** the control is idle, uploading and showing an error
- **THEN** the control is full width, the hint wraps under the button, the file name and messages wrap and are never truncated, and the page has no horizontal scroll

#### Scenario: web-media/R1-S12 A dropped file of another type is refused like a picked one
- **GIVEN** the image control idle, on the teacher endpoint (a browser test)
- **WHEN** a PDF is dropped on the zone, and a PDF is pasted
- **THEN** the drop is default-prevented, the file is not decoded or sent, and the alert "Use JPEG, PNG, WebP or GIF" shows as in web-media/R4-S7
- **AND** the paste is ignored: it is not default-prevented, nothing starts and no message shows

#### Scenario: web-media/R1-S13 A drop or paste while busy is ignored
- **GIVEN** the image control with the upload held, and in a second run while an image is prepared (a browser test)
- **WHEN** a PNG is dropped on the zone, pasted into the control and a text is dropped on it
- **THEN** the drop events are default-prevented, no second file is taken, no second request is sent, the file row and the bar stay those of the first file, and no notice shows

#### Scenario: web-media/R1-S14 The student endpoint has its own format lists
- **GIVEN** the image control and the audio control on the student endpoint, UI language `en`, then `ru` (a browser test)
- **WHEN** they are shown, and a GIF is picked on the image control
- **THEN** the `accept` of the image input is `image/jpeg,image/png,image/webp` plus `.jpg,.jpeg,.png,.webp`, and of the audio input `audio/webm,audio/mp4` plus `.webm,.mp4`; the texts read "JPEG, PNG or WebP." and "WebM or MP4." (`ru` "JPEG, PNG или WebP." and "WebM или MP4.")
- **AND** the GIF is refused in the browser with the unsupported-type alert "Use JPEG, PNG or WebP" (`ru` "Выберите JPEG, PNG или WebP"; for audio "Use WebM or MP4", `ru` "Выберите WebM или MP4"), and no request is sent
- **AND** the student control shows no size and no library line, and sends no limits request

### Requirement: R2 Upload with progress, cancel and the result

After a file is taken the control SHALL show its name, a progress bar (`role="progressbar"`) with percent text and "Cancel", send it with the exported `uploadMedia`, and on 201 give `{id, kind, contentType, sizeBytes}` to the host and show a success line. `uploadMedia` SHALL use XHR with the progress callback, abort signal, CSRF header and the shared `ApiError` mapping.

#### Scenario: web-media/R2-S1 uploadMedia sends the multipart request and returns the result
- **GIVEN** a fake `XMLHttpRequest` (a Vitest test) and the cookie `XSRF-TOKEN=abc`
- **WHEN** `uploadMedia` is called with the endpoint `/api/teacher/media` and a file, and in a second run with `/api/student/media` and a Blob, and the fake answers 201 with `{"id":"m1","kind":"image","contentType":"image/png","sizeBytes":123}`
- **THEN** one `POST` goes to the endpoint with a `FormData` body whose part `file` is the file (a Blob with a name), the header `X-XSRF-TOKEN: abc` and the `Accept` value of the API client headers
- **AND** the promise resolves with the answer's `{id, kind, contentType, sizeBytes}`

#### Scenario: web-media/R2-S2 uploadMedia reports progress
- **GIVEN** the fake `XMLHttpRequest` and a progress callback (a Vitest test)
- **WHEN** the fake fires `upload.onprogress` with 0 of 1000, 420 of 1000 and 1000 of 1000 bytes, and one event that is not length-computable
- **THEN** the callback gets the loaded and total bytes of the three computable events in order and is not called for the other one

#### Scenario: web-media/R2-S3 The abort signal cancels the request
- **GIVEN** the fake `XMLHttpRequest` and an `AbortController` (a Vitest test)
- **WHEN** the signal is aborted while the request is open, and in a second run before `uploadMedia` is called
- **THEN** in the first run `abort()` of the request is called and the promise rejects with an abort error that is not an `ApiError`
- **AND** in the second run no request is sent and the promise rejects the same way

#### Scenario: web-media/R2-S4 A 401 or a 403 FORBIDDEN from an upload calls the session handlers
- **GIVEN** the fake `XMLHttpRequest`, a handler set by `setUnauthorizedHandler`, a handler set by `setForbiddenHandler` that resolves after a delay, and a session (a Vitest test)
- **WHEN** the fake answers 401 with a problem body of code `UNAUTHENTICATED`, in a second run after the session epoch has moved; and 403 with code `FORBIDDEN`, in a second run after the epoch has moved, and 403 with code `CSRF_INVALID`
- **THEN** for the 401 the promise rejects with an `ApiError` with status 401 and code `UNAUTHENTICATED`, and the handler is called once with the page address the upload was sent from, as `apiRequest` does for the same answer
- **AND** for the 403 `FORBIDDEN` the forbidden handler is called once with the same address and awaited, the promise rejects with the `ApiError` only after it resolved, as `apiRequest` does
- **AND** after the epoch moved neither handler is called, and for `CSRF_INVALID` the forbidden handler is not called, as for `apiRequest`

#### Scenario: web-media/R2-S5 Status 0 is a network error
- **GIVEN** the fake `XMLHttpRequest` (a Vitest test)
- **WHEN** the request ends with `onerror`, and in a second run with `onloadend` at status 0 (as when the proxy closes a body over its limit)
- **THEN** the promise rejects with an `ApiError` with no status that is not a problem response, and the control treats it as a network failure (web-media/R3-S8)

#### Scenario: web-media/R2-S6 A failed answer becomes an ApiError like apiRequest builds it
- **GIVEN** the fake `XMLHttpRequest` (a Vitest test)
- **WHEN** it answers 413 with `application/problem+json` `{"code":"FILE_TOO_LARGE","limitBytes":10485760}`, 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, 415 `UNSUPPORTED_FILE_TYPE`, and a bare 413 with a `text/html` body
- **THEN** the promise rejects each time with an `ApiError` with the status, code, translated message and `limitBytes` the shared parser gives (web-client/R5-S7), and with no code and no `limitBytes` for the bare 413

#### Scenario: web-media/R2-S7 A picked file shows its name and a progress bar with percent
- **GIVEN** the image control with a fake XHR held at 42% (a browser test), UI language `en`
- **WHEN** a PNG named `photo.png` is picked
- **THEN** the control shows the file name, a bar with `role="progressbar"` named "Upload progress: photo.png" with value 42 of 100, the text "42%", and a "Cancel" button, and "Choose file" is dimmed and natively `disabled`, so a press on it does nothing
- **AND** when focus was on "Choose file" or inside the control, it moved to "Cancel" at the start; when it was on another control or on `<body>`, it did not move
- **AND** the host's `onBusyChange` was called with `true`; a second file taken meanwhile is ignored (web-media/R1-S13)
- **AND** while an image is prepared (web-media/R4) the bar shows 0% and the line "Preparing photo.png…"

#### Scenario: web-media/R2-S8 Cancel aborts the upload
- **GIVEN** the image control with the upload held (a browser test)
- **WHEN** the person presses "Cancel"
- **THEN** the request is aborted, the file row and the bar are gone, a neutral status with an icon and the words "Upload canceled." shows (a `StatusMessage`, `role="status"`), no error shows, `onUploaded` is not called, `onBusyChange(false)` is called, and "Choose file" is enabled
- **AND** while the upload runs "Cancel" is the only tab stop of the control and pressing it with Enter or Space works

#### Scenario: web-media/R2-S9 On success the result goes to the host
- **GIVEN** the teacher image control and a fake XHR that answers 201 `{id: "m1", kind: "image", contentType: "image/png", sizeBytes: 1258291}` (a browser test)
- **WHEN** the upload ends
- **THEN** `onUploaded` is called once with exactly `{id, kind, contentType, sizeBytes}`, `onBusyChange(false)` is called, and the control shows a success status "Uploaded: photo.png, 1.2 MB." with "Choose file" still enabled and its label unchanged
- **AND** the limits are requested again and the library line shows the new used size (web-media/R3-S11)
- **AND** on the student endpoint no limits request is made

#### Scenario: web-media/R2-S10 Focus returns to the button only when it would otherwise be lost
- **GIVEN** the control with focus on "Choose file" or on "Cancel", or on `<body>` after a page-wide paste, in one run; in another run the person has moved focus to a text field outside the control (a browser test)
- **WHEN** the upload ends in success, cancel or an error
- **THEN** focus is on "Choose file" in the first case, and stays on the other control in the second case
- **AND** focus is never left on `<body>` because the pressed "Cancel" left the page

#### Scenario: web-media/R2-S11 Progress and results are announced without the percent
- **GIVEN** the control with a screen reader's view of the page (a browser test)
- **WHEN** a file is taken, the upload runs through 0%, 42% and 100%, and ends
- **THEN** a polite `role="status"` region that exists before its text changes announces the start "Uploading photo.png…" and the end ("Uploaded: …" or "Upload canceled."), the percent text is `aria-hidden` and is never announced, and an error is a `role="alert"`

#### Scenario: web-media/R2-S12 Cancel while an image is prepared sends nothing
- **GIVEN** the image control with a large JPEG whose preparation is held (`createImageBitmap` cannot be aborted) (a browser test)
- **WHEN** the person presses "Cancel" while "Preparing photo.png…" shows, and then the preparation ends
- **THEN** the control shows the canceled status at once, `onBusyChange(false)` is called, no request is ever sent, no error shows, `onUploaded` is not called, and the end of the preparation changes nothing

#### Scenario: web-media/R2-S13 Unmounting the control during an upload aborts it
- **GIVEN** the image control with the upload held, in a host that can remove it (a browser test, and a component test with the fake XHR)
- **WHEN** the host unmounts the control, and then the held request would end with 201 or an error
- **THEN** the request is aborted, and neither `onUploaded` nor `onBusyChange` is called after the unmount, and no state update or console error follows

#### Scenario: web-media/R2-S14 The late end of an aborted upload does not touch a new file
- **GIVEN** the image control, an upload of `a.png` canceled by "Cancel" while its fake request ends only after a delay, and `b.png` picked in the meantime (a browser test)
- **WHEN** the request of `a.png` ends late with 201, then in a second run with an error
- **THEN** the control keeps showing `b.png` and its progress, no success, error or canceled line of `a.png` shows, `onUploaded` is not called for `a.png`, and `b.png` ends on its own result

### Requirement: R3 Errors and limits

The control SHALL check the size before sending against the limits of `GET /api/teacher/media/limits`, and SHALL show under the control, in plain words with the fix, an unsupported type, a file too large, a full library, a network failure with "Try again", and any other failure. A failed limits request SHALL NOT block an upload. A teacher sees "Library: <used> of <quota>".

#### Scenario: web-media/R3-S1 An audio file over the limit is refused before sending
- **GIVEN** the teacher audio control with limits `audio.maxBytes` 31457280 and a fake XHR that records requests (a browser test)
- **WHEN** a file of 31457281 bytes is picked, and a file of 31457280 bytes
- **THEN** the first sends no request and shows the alert "The file is larger than 30 MB"
- **AND** the second is sent

#### Scenario: web-media/R3-S2 An image is checked as resized, a GIF as picked
- **GIVEN** the teacher image control with `image.maxBytes` 10485760 (a browser test)
- **WHEN** a 15 MB JPEG that is 1 MB after resizing is picked, a JPEG that is still over 10 MB after resizing, and a 12 MB GIF
- **THEN** the first is sent and the control shows the resized size ("1 MB after resizing")
- **AND** the second is refused with "The file is larger than 10 MB" and no request
- **AND** the GIF is checked as picked, sent unchanged, and refused with the same message

#### Scenario: web-media/R3-S3 A failed or slow limits request does not block an upload
- **GIVEN** the teacher control with the limits request answering 500, in a second run held while a file is picked, and in further runs answering 200 with a body that is not limits: `{}`, a `maxBytes`, `usedBytes` or `quotaBytes` that is not a number, or `types` that is not a list of strings (a browser test)
- **WHEN** a file is picked
- **THEN** the file is sent with no size check, the text names the formats only, no banner and no library line show, and the server's answers (R3-S5, R3-S6) still apply
- **AND** after a successful upload, a second limits request answered with such a body keeps the last library line and limits, as the 500 of R3-S12 does

#### Scenario: web-media/R3-S4 An unsupported type shows the fix for its kind
- **GIVEN** a fake XHR answering 415 `UNSUPPORTED_FILE_TYPE`, UI language `en`, then `ru` (a browser test)
- **WHEN** a file is uploaded by the image control, and by the audio control
- **THEN** a danger status with `role="alert"` under the control reads "Use JPEG, PNG, WebP or GIF" for an image and "Use MP3 or M4A" for audio (`ru` "Выберите JPEG, PNG, WebP или GIF", "Выберите MP3 или M4A"; on the student endpoint the texts of web-media/R1-S14), the file row is gone, and focus follows web-media/R2-S10

#### Scenario: web-media/R3-S5 A file too large shows the limit
- **GIVEN** a fake XHR, the teacher control with limits known, and the same with limits failed, and the student control (a browser test)
- **WHEN** the answer is 413 `FILE_TOO_LARGE` with `limitBytes` 10485760, a bare 413 without a code, and a 413 without `limitBytes`
- **THEN** with `limitBytes` the alert reads "The file is larger than 10 MB" with that number
- **AND** without it, the number from the limits request is used when the control has it
- **AND** without any number, as on the student endpoint or after a failed limits request, the alert reads "The file is too large"

#### Scenario: web-media/R3-S6 A full library shows the quota
- **GIVEN** a fake XHR answering 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, the teacher control whose last limits answer had `usedBytes` 1072693248 (a browser test)
- **WHEN** a file is uploaded
- **THEN** the alert reads "Your library is full: 1023 MB of 1 GB. New files cannot be added." with the numbers formatted in the UI language
- **AND** when the used size is not known the alert reads "Your library is full."

#### Scenario: web-media/R3-S7 On the student endpoint both 409 answers read one message
- **GIVEN** the student control and a fake XHR (a browser test)
- **WHEN** the answer is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` (the student quota), and 409 without `limitBytes` (the teacher cap)
- **THEN** both show the alert "There is no space left for answer files" with no number

#### Scenario: web-media/R3-S8 A network failure keeps the file for a retry
- **GIVEN** the control and a fake XHR that fails with status 0 once and then answers 201 (a browser test)
- **WHEN** a file is uploaded and fails, and the person presses "Try again"; in a second run the same happens, except that the request fails as soon as the control shows the file as uploading
- **THEN** the control shows the file name and an error with "Try again" under it ("The connection was lost. The file was not uploaded."), focus is on "Choose file" and "Try again" is the next tab stop
- **AND** "Try again" sends the already prepared file again without preparing it a second time and ends in the success of web-media/R2-S9

#### Scenario: web-media/R3-S9 Any other failure shows a generic error with a retry
- **GIVEN** a fake XHR answering 500, 400 `VALIDATION_FAILED`, 404 with a non-problem body, and 201 with a body that is not the uploaded media: not JSON, no usable `id`, or a `sizeBytes` that is not a number (a browser test)
- **WHEN** a file is uploaded
- **THEN** each time the file name stays and the alert reads "The file could not be uploaded. Try again." with "Try again" under it (`ErrorWithRetry`, as for the network failure), and the raw code is never shown
- **AND** "Try again" sends the same already prepared Blob again, with no second preparation, and ends in the success of web-media/R2-S9
- **AND** after such a 201 no success line shows, the upload is not reported as done, and the text "The connection was lost. The file was not uploaded." is not shown

#### Scenario: web-media/R3-S10 An error clears when the next file is taken
- **GIVEN** the control showing an error, a success line or a canceled line (a browser test)
- **WHEN** the person takes another file
- **THEN** the previous message is gone and the new state shows alone

#### Scenario: web-media/R3-S11 The teacher sees the library line
- **GIVEN** the teacher control with limits `usedBytes` 125829120 and `quotaBytes` 1073741824, UI language `en`, then `ru` (a browser test)
- **WHEN** the control is idle, after a successful upload whose second limits answer has `usedBytes` 127139411, and with the limits request failed
- **THEN** it reads "Library: 120 MB of 1 GB" (`ru` "Библиотека: 120 МБ из 1 ГБ"), then "Library: 121.2 MB of 1 GB" after the upload
- **AND** with a failed request no library line shows, and the student control never shows one

#### Scenario: web-media/R3-S12 A failed limits refresh after a success keeps the last library line
- **GIVEN** the teacher control with the first limits answer `usedBytes` 125829120 and `quotaBytes` 1073741824, and a second limits request that answers 500 (a browser test)
- **WHEN** an upload succeeds and the limits are requested again
- **THEN** the success line shows, `onUploaded` was called once, and the library line still reads "Library: 120 MB of 1 GB" with no banner and no error
- **AND** the size checks of web-media/R3-S1 and R3-S2 still use the last known limits, and a new pick clears the success line as in web-media/R3-S10

### Requirement: R4 Image preparation

`prepareImage(file): Promise<Blob>` SHALL return a Blob made from the file's bytes (not its declared type): a JPEG, PNG or WebP of at most 2048 px on its longest side, never enlarged, re-encoded in the browser with no EXIF, or a GIF unchanged. Where the browser cannot encode WebP, a WebP SHALL come out as PNG, or as JPEG when that PNG is over 10485760 bytes. It SHALL refuse any other file and any file it cannot decode, and never use a `blob:` URL.

#### Scenario: web-media/R4-S1 A large JPEG is resized and loses its EXIF
- **GIVEN** a JPEG of 3000 by 1500 px with an EXIF block with a GPS entry, on the fixture page in `desktop-chromium`, `phone-chrome` and `phone-safari`
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob is `image/jpeg`, decodes to 2048 by 1024 px (the same ratio), and its bytes hold no `Exif` marker

#### Scenario: web-media/R4-S2 A small image is re-encoded and not enlarged
- **GIVEN** a JPEG of 800 by 600 px with an EXIF block, on the fixture page in the three projects
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob decodes to 800 by 600 px and its bytes hold no `Exif` marker

#### Scenario: web-media/R4-S3 PNG and WebP keep their format
- **GIVEN** a PNG and a WebP of 3000 by 1000 px on the fixture page in the three projects
- **WHEN** `prepareImage` is called with each
- **THEN** the PNG comes out as `image/png` of 2048 by 683 px
- **AND** the WebP comes out as `image/webp` of 2048 by 683 px where the browser can encode WebP, and otherwise with the type the browser actually produced (as `image/png` in Safari when that PNG is at most 10485760 bytes, and as the JPEG of web-media/R4-S11 when it is over), which is one of the types the server accepts, and the Blob's own type is the one used afterwards

#### Scenario: web-media/R4-S4 A GIF is returned unchanged
- **GIVEN** an animated GIF of 3000 by 1000 px on the fixture page in the three projects
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob has the same bytes and type `image/gif` as the file, with no resize, so the animation stays

#### Scenario: web-media/R4-S5 A phone photo's orientation is applied
- **GIVEN** a JPEG whose EXIF orientation is 6 (rotated 90 degrees), 2000 by 1000 px stored, on the fixture page in `desktop-chromium` and `phone-chrome`
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob decodes to 1000 by 2000 px, upright, with no `Exif` marker
- **AND** the same check in Safari is a live-check item, not a proof

#### Scenario: web-media/R4-S6 The type comes from the bytes
- **GIVEN** the pure logic with stubbed decoding (a Vitest test)
- **WHEN** it gets a PNG named `a.jpg` with an empty `type`, a JPEG typed `image/png`, a HEIC file, a text file named `a.png`, and an empty file
- **THEN** the first two are treated as PNG and JPEG by their first bytes
- **AND** the last three are refused before any decoding with the error the control maps to the unsupported-type message

#### Scenario: web-media/R4-S7 A file that cannot be decoded is refused
- **GIVEN** a JPEG cut off after its header, and a stub whose canvas encoding returns `null` (a browser test and a Vitest test)
- **WHEN** `prepareImage` is called
- **THEN** it rejects with the same unsupported-type error, and the control shows "Use JPEG, PNG, WebP or GIF" with `role="alert"` and sends no request

#### Scenario: web-media/R4-S8 No blob URL is used
- **GIVEN** the fixture page with `URL.createObjectURL` and `HTMLImageElement` creation spied (a browser test)
- **WHEN** `prepareImage` is called with a JPEG and a PNG
- **THEN** `URL.createObjectURL` is never called and no `<img>` element is created, so the teacher path works under the page's content security policy

#### Scenario: web-media/R4-S9 The size maths and the type choice
- **GIVEN** the pure logic (a Vitest test)
- **WHEN** it computes the target size for 3000 by 1500, 1500 by 3000, 2048 by 2048, 2049 by 100, 800 by 600 and 1 by 5000, and the output type for each input type with an encoder that can and cannot produce WebP
- **THEN** the longest side is at most 2048 and the ratio is kept, with rounded whole pixels of at least 1; a smaller image keeps its size; JPEG is encoded at quality 0.85; the output type is the Blob's actual type when the encoder fell back, except that a WebP whose PNG is over 10485760 bytes comes out as the JPEG of web-media/R4-S11

#### Scenario: web-media/R4-S10 The control shows and checks the resized file
- **GIVEN** the teacher image control with a picked JPEG of 15 MB that is 1.2 MB after resizing (a browser test)
- **WHEN** the file is prepared and sent
- **THEN** the control shows "1.2 MB after resizing", sends the prepared Blob (never the picked file), and the size check of web-media/R3-S2 is made on it

#### Scenario: web-media/R4-S11 A WebP whose PNG is too large comes out as JPEG
- **GIVEN** a browser that cannot encode WebP (asked for WebP, it produces PNG)
- **WHEN** `prepareImage` is called with a WebP whose PNG is over 10485760 bytes
- **THEN** the Blob is `image/jpeg` encoded at quality 0.85, of the same pixel size as that PNG, with no `Exif` marker, white where the picture was transparent, and the rest of the picture kept
- **AND** a PNG of exactly 10485760 bytes is kept, with its transparency, and a PNG input whose result is over that size stays PNG
- **AND** the bytes of the WebP file are never returned
- **AND** a Vitest test with stubbed encoding and canvas proves the threshold, the quality, the same size, the removed `Exif`, the PNG input, that the file is not returned, and that white is painted only for JPEG; a browser test that forces the PNG fallback proves a real JPEG with no `Exif`, of the same pixel size, with a white transparent corner and an opaque non-white area kept
