# Spec Delta

## MODIFIED Requirements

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
