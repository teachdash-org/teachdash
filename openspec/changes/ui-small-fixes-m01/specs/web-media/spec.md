## MODIFIED Requirements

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
- **GIVEN** a fake XHR answering 500, 400 `VALIDATION_FAILED`, 404 with a non-problem body, and 201 with a body that is not the uploaded media: not JSON, no usable `id`, a `sizeBytes` that is not a number, or a `kind` or `contentType` that is not a string (a browser test)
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
