# Spec Delta

## MODIFIED Requirements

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
