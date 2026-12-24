## MODIFIED Requirements

### Requirement: R1 The teacher adds a Voice recording item, edits its task, text and time limit, and previews it

The client SHALL register the type `voice-recording` (eighteenth entry; group "Recorded answers", first). Its Editor SHALL hold "Task" (Markdown, required), "Text to read aloud (optional)" and "Time limit in seconds" (a whole number 1 to 180, "up to 3 minutes"), emit `{prompt, text?, timeLimitSeconds}`, and show a client check and a 400 at `payload.prompt|text|timeLimitSeconds`. "How students see it" SHALL show the prompt, the text, the limit and a disabled "Record" with a note.

#### Scenario: web-item-voice-recording/R1-S1 The registry entry of the type
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entry of `voice-recording` is read, `initialPayload` is called with "en" and with "ru" (twice), and `outlineText` and `answerBody` are called
- **THEN** it is the eighteenth entry (index 17), its names are the keys `items.types.voiceRecording.short`, `.full` and `.description` ("Voice", "Voice recording", "The student records the answer by voice."; «Голос», «Запись голоса», «Ученик записывает ответ голосом.») and its icon is the catalogue's `tVoiceRecording`
- **AND** `initialPayload` returns a new object each call, `{"prompt": "Describe what students should record.", "timeLimitSeconds": 60}` in the first run and `{"prompt": "Опишите, что ученикам нужно записать.", "timeLimitSeconds": 60}` in the second, the prompt being in the UI language whatever `lang` is, with no `text` key
- **AND** the entry has no `draftPayload` and no `draftFocus` (`image` stays the only entry with `draftFocus`, web-content-items R7-S18), and has `answerBody`, `check` and `AnswerResult`; `answerBody({"mediaId": "<uuid>"})` returns `{"mediaId": "<uuid>"}` and nothing else
- **AND** `outlineText({"prompt": "\n\nFirst line\nSecond line", "timeLimitSeconds": 60})` returns "First line" (the first non-blank line as written, blank by the shared `isBlank`, no Markdown stripping) and `""` for a blank or non-string prompt and for `null`, and never throws
- **AND** the picker lists it under the group label "Recorded answers" («Ответ записью») as its first entry (web-item-photo-answer R1 adds the second), and a pick creates it at once (web-content-items R2-S32)

#### Scenario: web-item-voice-recording/R1-S2 `project` gives the student's content and drops what a student cannot use
- **GIVEN** the entry's `project` (a unit test) and the payloads `{"prompt": "Read.", "text": "The cat sat.", "timeLimitSeconds": 90}`, `{"prompt": "Read.", "text": "  \n ", "timeLimitSeconds": 60}`, `{"prompt": 5, "timeLimitSeconds": 0}`, `{"prompt": "Read.", "timeLimitSeconds": 181}`, `{"prompt": "Read.", "timeLimitSeconds": "60"}` and `null`
- **WHEN** `project` is called with each
- **THEN** the results are `{"prompt": "Read.", "text": "The cat sat.", "timeLimitSeconds": 90}`, `{"prompt": "Read.", "timeLimitSeconds": 60}`, `{"prompt": ""}`, `{"prompt": "Read."}`, `{"prompt": "Read."}` and `{"prompt": ""}`: `text` only when it is a non-blank string (as written, never trimmed), `timeLimitSeconds` only when it is a JSON integer from 1 to 180, and the call is total and never throws
- **AND** the backend's student projection `{prompt, text?, timeLimitSeconds}` is accepted by the View unchanged, so the share preview and the student page use the same View

#### Scenario: web-item-voice-recording/R1-S3 The Editor is a task area, a text area and a time-limit input, named and in order
- **GIVEN** a selected Voice recording item at 80rem and wider, in a second run at 360 CSS px, and in a third run with the UI language `ru` (a component test, and a Playwright test for the computed width)
- **WHEN** the editor is shown and the teacher presses Tab from the Title field
- **THEN** after the Title field the controls are, in this order and one column `--space-block` apart, a native text area labelled "Task" («Задание») with six rows, a native text area labelled "Text to read aloud (optional)" («Текст для чтения вслух (необязательно)») with six rows, and a text input labelled "Time limit in seconds" («Лимит времени в секундах») with `inputmode="numeric"`, then the footer's "Save" and "Discard"
- **AND** the time-limit input is `--answer-width` wide and is described (`aria-describedby`) by the hint "A whole number from 1 to 180 (up to 3 minutes)." («Целое число от 1 до 180 (до 3 минут).», U+00A0 before «минут»), in `--text-small` muted; the other two fields are full width
- **AND** the Editor has no upload control, never calls `onBusy`, adds no key handler (Tab moves on, Enter is a line break in a text area) and shows no horizontal scroll at 360 CSS px, in either language

#### Scenario: web-item-voice-recording/R1-S4 Typing emits the payload as typed, mounting emits nothing
- **GIVEN** the Editor over the payload `{"prompt": "Read.", "text": "The cat sat.", "timeLimitSeconds": 60}` (a component test)
- **WHEN** nothing is typed, then the teacher types " more" at the end of the task, clears the text, types "007" into the time limit, replaces it with "7x", and clears it
- **THEN** mounting calls `onChange` zero times; after each change `onChange` receives `{prompt, ...}` with the task as typed (never trimmed), no `text` key when the text is blank by `isBlank` (a non-blank text goes as typed), `timeLimitSeconds` the number 7 for "007" (all ASCII digits), the cleaned string "7x" for "7x" (which the check refuses), and no `timeLimitSeconds` key when the input is blank
- **AND** the three fields take the payload's values again only when it no longer matches what they emit (Discard, "Load saved version"), so the caret and the typed "007" stay while the teacher types

#### Scenario: web-item-voice-recording/R1-S5 The check stops Save before any request and marks every wrong field at once
- **GIVEN** the Editor of a saved item with the task blank and the time limit "181", in a second run the time limit blank, in a third run the time limit "1.5", in a fourth a valid item with a blank text, and the UI language `en`, then `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first run no `PATCH` is sent, the Task field is marked (`aria-invalid="true"`, the danger border, `FieldError` under it, described by it, no `role="alert"`) with "Enter the task." («Введите задание.») and the time-limit input with "Enter a whole number of seconds from 1 to 180." («Введите целое число секунд от 1 до 180.»), `REQUIRED` at `payload.prompt` and `INVALID_FORMAT` at `payload.timeLimitSeconds`, and focus is on the Task field, the topmost marked control
- **AND** the second run gives `REQUIRED` at `payload.timeLimitSeconds` with "Enter the time limit." («Введите лимит времени.»), the third run `INVALID_TYPE` at `payload.timeLimitSeconds` with the range message, and the fourth sends one `PATCH` with no `text` key
- **AND** the client checks neither the length of the task nor of the text (the backend's 20000 is the only check), the messages stay while the teacher types and are gone at the next Save, "Save" is enabled and never shows "Saving…" for a refused check

#### Scenario: web-item-voice-recording/R1-S6 A backend 400 is shown at the field of its path
- **GIVEN** the Editor of a saved item and the `PATCH` answered 400 `VALIDATION_FAILED` with `payload.prompt` `TOO_LONG` and `payload.text` `TOO_LONG`; in later runs `payload.prompt` `REQUIRED`, `payload.timeLimitSeconds` `INVALID_FORMAT`, `payload.timeLimitSeconds` `INVALID_TYPE`, `payload.text` `REQUIRED` and `payload.prompt` `INVALID_TYPE`, and `payload` `UNKNOWN_FIELD` (a mocked 400 per run), in `en` and in `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the first run marks the Task field "The task is longer than 20,000 characters. Shorten it." («Задание длиннее 20 000 символов. Сократите его.») and the text area "The text to read aloud is longer than 20,000 characters. Shorten it." («Текст для чтения вслух длиннее 20 000 символов. Сократите его.»), the number through `Intl.NumberFormat` of the UI language and U+00A0 before «символов», focus on the Task field, no footer banner
- **AND** the later runs show "Enter the task.", the range message of R1-S5 for `INVALID_FORMAT` and `INVALID_TYPE` at the time limit, and the shared `fieldErrors.REQUIRED` and `fieldErrors.INVALID_TYPE` for the unreachable `payload.text` `REQUIRED` and `payload.prompt` `INVALID_TYPE`
- **AND** the path `payload`, which no control shows, adds the footer banner "Some of the entered values are not valid." with focus on "Save" (web-content-items R7-S13), and a mixed case adds it to the marks (R7-S14)

#### Scenario: web-item-voice-recording/R1-S7 "How students see it" shows the View with a disabled Record and a note
- **GIVEN** the Editor with the task "Describe your room.", the text "My room is small.", the limit 60, and in a second run a blank task, at 80rem and wider, UI language `en` (a component test; the colour and size values are Playwright assertions)
- **WHEN** the preview delay has passed
- **THEN** the box shows the task through `Content`, the label "Read aloud" (600) over the text through `Content`, the muted line "You can record up to 1 minute.", the button "Record" natively `disabled` with the disabled opacity, and under it the muted note "Students record their answer here." («Здесь ученики записывают ответ.»), in `--text-base`, `--text-reading` box on the sunken fill
- **AND** the preview calls neither `getUserMedia` nor `MediaRecorder`, so the teacher is never asked for the microphone, and a press on the disabled button does nothing
- **AND** a blank task shows the muted line `items.editor.preview.empty` alone, and the lesson preview page shows the same View with the same disabled "Record"

#### Scenario: web-item-voice-recording/R1-S8 A new item is created, edited and saved against the real backend
- **GIVEN** a logged-in teacher with a lesson part, on `desktop-chromium`, `phone-chrome` and `phone-safari` (a Playwright test against the real backend)
- **WHEN** the teacher picks "Voice recording", edits the task, types a text to read aloud, sets the time limit to 90, presses "Save", reloads, and then sets the task to 20001 characters and presses "Save"
- **THEN** the pick created the item at once with the starting task and the limit 60 (web-content-items R2-S32), the first Save sends `{"prompt", "text", "timeLimitSeconds": 90}`, and after the reload the three fields hold the saved values and the preview reads "You can record up to 1 minute 30 seconds."
- **AND** the 20001-character task is refused by the real backend with `payload.prompt` `TOO_LONG`, the Task field shows its message and has the focus, and the typed task stays

#### Scenario: web-item-voice-recording/R1-S9 The time-limit input has one reading rule and a stated result for each kind of input
- **GIVEN** the Editor over a saved valid item (a component test), the UI language `en`, and in a second run `ru`
- **WHEN** the teacher types into the time limit, one input per run, "0", "1", "180", "181", "60 " (a trailing space), " 60" (a leading space), "-5", "1.5", "1e2", "99999999999999999999" (above `Number.MAX_SAFE_INTEGER`), a string of 400 ASCII digits, "６０" (full-width digits), "٦٠" (Arabic-Indic digits), and presses "Save"
- **THEN** an input is read as a number only when every character is an ASCII digit `0` to `9` (the test is `[0-9]`, never `\d` or any Unicode digit) and the value emitted is the number the digits read as; any other input is emitted as typed, never trimmed
- **AND** "1" and "180" are accepted and one `PATCH` carries `timeLimitSeconds` 1 and 180 (the boundaries); "0", "181", the 20-digit string and the 400-digit string give `INVALID_FORMAT` at `payload.timeLimitSeconds` with no `PATCH`, and reading a long string never throws (the number may be imprecise or `Infinity`, and is never sent)
- **AND** "60 ", " 60", "-5", "1.5", "1e2", "６０" and "٦٠" give `INVALID_TYPE` at `payload.timeLimitSeconds` with no `PATCH`, each with the range message of R1-S5 in the UI language
