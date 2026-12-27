# web-item-voice-recording Specification

## Purpose

The Voice recording item type of lesson content: the teacher edits its task, optional
text to read aloud and time limit in the item editor and sees a disabled recorder in the
preview; the student records a take in the browser, reviews it and uploads it as the
answer; the stored recording is played from the lesson page and from the teacher's
results.

## Requirements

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

### Requirement: R2 The recorder shows one state at a time, each with its text and one next action

The student View SHALL be in exactly one of the states not supported, ready, asking permission, permission denied, no microphone, recording and stopped by the limit, each with its own text, one primary next action, a named focus target and one announcement (design.md "States"). It SHALL request the microphone only after "Record" is pressed, record in `audio/webm;codecs=opus` else `audio/mp4`, never rely on `duration`, and upload nothing.

#### Scenario: web-item-voice-recording/R2-S1 Without `MediaRecorder`, `getUserMedia` or a usable format the recorder says so
- **GIVEN** the controlled View (Vitest with `vi.stubGlobal`) with no `MediaRecorder`; in a second run no `navigator.mediaDevices.getUserMedia`; in a third `MediaRecorder.isTypeSupported` false for both formats; and the same three in Playwright with the init-script fake on `desktop-chromium`, `phone-chrome` and `phone-safari`
- **WHEN** the View is mounted
- **THEN** in each run the recorder is the neutral `StatusMessage` "This browser cannot record audio. Open the lesson in an up-to-date Chrome, Edge, Firefox or Safari." («Этот браузер не умеет записывать звук. Откройте урок в актуальной версии Chrome, Edge, Firefox или Safari.») with no button and no request, and the frame's "Send" is untouched
- **AND** `isTypeSupported` is called with `audio/webm;codecs=opus` first and, only when that is false, with `audio/mp4`; no other type is tried, and no `audioBitsPerSecond` is passed

#### Scenario: web-item-voice-recording/R2-S2 The ready state shows the task, the limit and "Record", and asks for nothing
- **GIVEN** the controlled View over `{prompt, text, timeLimitSeconds: 60}` with a supporting `MediaRecorder` fake and no stored answer, in a second run a stored answer `{mediaId}` (a component test; Playwright with the fake for the shot)
- **WHEN** the View is mounted
- **THEN** it shows the task, the label "Read aloud" over the text when there is one, and in a `Panel` the muted line "You can record up to 1 minute." and the one primary button "Record" (“Record” keeps its natural width (no `fullWidth`) and the page has no horizontal scroll at 360 CSS px), and `getUserMedia` has not been called and focus has not moved
- **AND** with a stored answer the Panel also shows the muted note "You already sent a recording. A new one replaces it." («Вы уже отправили запись. Новая запись заменит её.»), and "Record" starts a recording with no confirmation
- **AND** in `ru` with a limit of 180 s the limit line is «Можно записать до 3 минут.», and with 125 s «Можно записать до 2 минут 5 секунд.» (genitive after «до»)
- **AND** "Record" is the one primary button of the Panel and carries no icon, and the frame's "Send" below stays as the frame draws it, a separate group

#### Scenario: web-item-voice-recording/R2-S3 "Record" asks for the microphone and "Cancel" is the way out
- **GIVEN** the View in the ready state and a `getUserMedia` that never settles, with the UI language `en`, and in a second run `ru` (a component test; Playwright with the fake `pending` mode)
- **WHEN** the student presses "Record", and then presses "Cancel"
- **THEN** `getUserMedia({audio: true})` was called inside the press handler, the Panel shows "Waiting for the microphone. Allow it in the browser prompt." («Ожидание микрофона. Разрешите его в запросе браузера.») as plain text, the same text is written to the hidden polite region (R2-S7), and the quiet button "Cancel" («Отмена») is the one action and has the focus
- **AND** "Cancel" returns to the ready state with focus on "Record"; a stream that arrives after the cancel is stopped at once (its tracks `stop()`ped) and no recording starts

#### Scenario: web-item-voice-recording/R2-S4 A refused permission shows how to allow the microphone, with "Try again"
- **GIVEN** the View with a `getUserMedia` rejecting with `NotAllowedError`, in a second run `SecurityError` (a component test; Playwright with the fake `denied` mode on all three projects)
- **WHEN** the student presses "Record"
- **THEN** the Panel shows the danger `ErrorWithRetry` (alert icon, `role="alert"`, mounted with its text) "The microphone is blocked for this site. Open the site settings next to the address, set Microphone to Allow, then press “Try again”. On a phone, also check the browser's microphone permission in the system settings." (Russian «Микрофон заблокирован для этого сайта. Откройте настройки сайта рядом с адресом, разрешите микрофон и нажмите «Повторить попытку». На телефоне также проверьте разрешение микрофона для браузера в системных настройках.») and "Try again" with the focus
- **AND** "Try again" asks again (the asking state of R2-S3) and, once the fake allows it, the recording starts

#### Scenario: web-item-voice-recording/R2-S5 A missing or unusable microphone shows its own text, with "Try again"
- **GIVEN** the View with a `getUserMedia` rejecting with `NotFoundError`, in further runs `NotReadableError`, `OverconstrainedError`, `AbortError` and a `TypeError`, and in two more runs a `getUserMedia` that grants a stream followed by a `new MediaRecorder(stream, {mimeType})` that throws `NotSupportedError` and by a `start()` that throws (a component test; Playwright with the fake `nodevice` mode)
- **WHEN** the student presses "Record"
- **THEN** every run shows the danger `ErrorWithRetry` "No microphone was found, or another app is using it. Connect a microphone or close the other app, then press “Try again”." («Микрофон не найден, или его использует другое приложение. Подключите микрофон или закройте другое приложение и нажмите «Повторить попытку».») with "Try again" focused, and no run reads `navigator.permissions`
- **AND** in the two throwing runs the granted stream's tracks were stopped at once (each `stop()` called), the recording indicator is off, no review is shown and no timer runs
- **AND** a press of "Try again" asks again

#### Scenario: web-item-voice-recording/R2-S6 A granted microphone starts the recording at once and shows the elapsed and remaining time
- **GIVEN** the View in the ready state over a limit of 60 with a granting `getUserMedia` and a `MediaRecorder` fake that fires `start` and `dataavailable` (a component test with fake timers), in a second run `desktop-chromium` only (skipped on `phone-chrome` and `phone-safari`) with the launch flags `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream` and `permissions: ['microphone']` (Playwright, a real `MediaRecorder`), and in a third run the init-script fake with `page.clock` installed on all three projects
- **WHEN** the student presses "Record", and then 12 seconds pass (on the faked clock in the first and third runs; in the second run the real clock is not stepped)
- **THEN** the recorder was created with the first supported format, `start()` was called with no timeslice and the Panel shows the decorative microphone icon with the word "Recording" («Идёт запись»), the elapsed time "0:12" (`--text-large`, 600, tabular), "0:48 left" («Осталось 0:48») muted, a `ProgressBar` named "Time used" at 20 percent and the primary button "Stop" («Остановить») with the focus, and no second press was needed
- **AND** the shown times are whole seconds, `m:ss`: the elapsed time is the floor of the seconds since the recorder's `start` event and the remaining time is the limit minus that floor, so the first and third runs show exactly "0:12" and "0:48 left", while the second run (a real recorder, no stepped clock) asserts only the state "Recording", an elapsed time matching `^\d:\d\d$`, a remaining time containing "left" and "Stop" with the focus
- **AND** the hidden polite region says "Recording started. You can record up to 1 minute." («Запись началась. Можно записать до 1 минуты.») once, and the visible timer is not a live region
- **AND** "Record" and "Stop" carry no icon, only their text
- **AND** no pulse or other animation is used: the state is the icon, the word and the ticking timer

#### Scenario: web-item-voice-recording/R2-S7 The remaining time is announced every 30 seconds and at 10 seconds, never every second
- **GIVEN** the recording state with `page.clock` installed (Playwright with the init-script fake, on all three projects), the limit 180 in the first run, 60 in the second, 10 in the third and 5 in the fourth
- **WHEN** the clock advances second by second to the limit
- **THEN** the remaining time is the limit minus the floor of the elapsed seconds (R2-S6), an announcement is written once, in the tick in which the shown remaining time first equals the value, and the hidden polite region receives, besides "Recording started…", "2 minutes 30 seconds left", "2 minutes left", "1 minute 30 seconds left", "1 minute left", "30 seconds left" and "10 seconds left" in the first run, "30 seconds left" and "10 seconds left" in the second, and nothing besides the start text in the third and fourth (no announcement at a remaining time equal to the limit, and none at 10 seconds when the limit is 10 or less)
- **AND** no announcement is made at any other second, and the visible timer text changes every second without being announced
- **AND** every announcement (these, and the texts of R2-S3, R2-S8, R3-S1, R3-S2 and R3-S4) goes through the always-rendered `LiveStatus` region, which is set to the empty string and then written in a later task (a `setTimeout` of 0) that is scheduled only after the empty string is rendered, also when a render is slow, never in the same React batch; a `MutationObserver` on the region logs the text changes and the test asserts the empty value between two equal texts, so a repeated text is announced again
- **AND** in a component test with a pending microphone request, where the student presses "Record", "Cancel" and "Record" again and the renders of the second "Record" are held until all timers due have run, the region's log is still the asking text of R2-S3, the empty string, the asking text

#### Scenario: web-item-voice-recording/R2-S8 The time limit stops the recording and keeps it
- **GIVEN** the recording state over a limit of 60 with the clock faked, and the `MediaRecorder` fake delivering one chunk on `stop()` (a component test; Playwright with `page.clock` on all three projects)
- **WHEN** 60 seconds pass after the recorder's `start` event
- **THEN** `stop()` was called once by the timer, the microphone tracks are stopped, and the recorder shows the review of R3-S1 with the neutral note "Time limit reached. Your recording is kept." («Лимит времени достигнут. Запись сохранена на странице.») as plain text, written to the hidden polite region too (R2-S7), and the length "1:00", the limit's own value when the timer fires (never `duration`)
- **AND** the Stop button is gone and focus is on the review line "Your recording", never on `<body>`, and "Use this recording" is the one primary action
- **AND** a press of "Stop" at 59.6 seconds ends the recording by the student as R3-S1 says and shows the length "0:59" (the floor of the elapsed seconds), and the timer's `stop()` is guarded by the recorder's `state`, so it never throws on an inactive recorder

#### Scenario: web-item-voice-recording/R2-S9 A microphone that stops mid-recording keeps what was recorded
- **GIVEN** the recording state with the fake delivering a chunk every second, and in a second run no chunk yet (a component test)
- **WHEN** the stream's track fires `ended` after 20 seconds, and in other runs the recorder fires `error`
- **THEN** the first run shows the review with the length "0:20" and the note "The microphone stopped working. The part you recorded is kept." («Микрофон перестал работать. Записанная часть сохранена.»), the tracks stopped
- **AND** with no data the recorder shows the no-microphone state of R2-S5 (its text, "Try again" with the focus) and no review, and an empty blob (size 0) is treated as no data

#### Scenario: web-item-voice-recording/R2-S10 The microphone is released and the blob URL revoked on every way out
- **GIVEN** a recording with a fake stream whose tracks count their `stop()` calls and `URL.createObjectURL` and `revokeObjectURL` stubs (a component test)
- **WHEN** the student presses "Stop", in other runs the limit passes, "Cancel" is pressed in the asking state, "Discard and record again" is confirmed (R3-S7), and the item is unmounted while recording, while in review, while asking with a `getUserMedia` that settles after the unmount, and while an upload runs (a student with a stored answer who presses the frame's "Answer again", which remounts the View)
- **THEN** in every run every track was stopped exactly when the recording ended or was left (a stream granted after the unmount is stopped at once and no recording starts), so the browser's recording indicator goes off, and every blob URL created was revoked on the discard, on the replacement by a new take and on the unmount
- **AND** no `setInterval` or `setTimeout` of the recorder runs after the unmount
- **AND** an upload running at the unmount is aborted through its `AbortSignal` and its late success calls no `onAnswer`, so the frame's value is never set to a file the student did not choose in the new View

#### Scenario: web-item-voice-recording/R2-S11 Nothing is uploaded until the student presses "Use this recording"
- **GIVEN** the View over a real or fake recorder with every request to `POST /api/student/media` recorded (Playwright on `desktop-chromium` with the Chromium fake-device flags, and on the phone projects with the init-script fake)
- **WHEN** the student records, stops, plays the take back and presses "Record again" and confirms, then records again and presses "Stop"
- **THEN** no request to `/api/student/media` is made in any of those steps, and exactly one is made after "Use this recording" (R3-S2)
- **AND** pressing the frame's "Send" in these steps sends no `PUT` (R3-S6)

#### Scenario: web-item-voice-recording/R2-S12 The recorder buttons never submit the frame's form, and `disabled` holds the controls that start or replace a take
- **GIVEN** the View inside the answer frame's `<form>` (a component test over `LessonItemView`) with `disabled` true while a `PUT` is held, and in a second run `disabled` false
- **WHEN** the student presses each recorder button and presses Enter on it
- **THEN** every recorder button has `type="button"` and a press submits no form and sends no `PUT`
- **AND** while `disabled` is true "Record", "Try again", "Use this recording" and "Record again" are natively disabled with the disabled opacity, while "Stop" and "Cancel" stay enabled, so a take in progress is never lost by a send, and nothing in the recorder moves focus to `<body>`

#### Scenario: web-item-voice-recording/R2-S13 Two Voice recording items on one page are independent
- **GIVEN** a lesson page with two Voice recording items, the fake recorder, in `desktop-chromium` (Playwright)
- **WHEN** the student records in the first item and presses "Stop", then records in the second
- **THEN** each item has its own state, timer, take, player and upload, a press in one never changes the other, and the review of the first stays while the second records
- **AND** no coordination is built between them: both may record at the same time, and a second browser tab is not handled

#### Scenario: web-item-voice-recording/R2-S14 Every state fits 360 CSS px in both languages and works by keyboard
- **GIVEN** the lesson page at 360 CSS px, in `en` and in `ru`, with the init-script fake on `desktop-chromium`, `phone-chrome` and `phone-safari` (a Playwright test; the unreachable state `asking` through the fake's `pending` mode)
- **WHEN** the recorder is brought to each state of R2 (not supported, ready, asking, denied, no microphone, recording, stopped by the limit) and the student uses only Tab, Shift+Tab, Enter and Space
- **THEN** in every state the page has no horizontal scroll, the Panel and its buttons lie inside the viewport, buttons wrap or fill the width without clipping, the long Russian texts wrap between words, and the touch height is at least `--control-height`
- **AND** the whole flow Record, Stop and, after R3, Use this recording, is reachable and operable by keyboard alone, with the focus ring shown, and `document.activeElement` is never `<body>` after any transition of the table

### Requirement: R3 The student reviews the take, uploads it with "Use this recording", and sees the errors under the recorder

After a take the View SHALL show a review: a native player on a blob URL, the length from the timer, "Use this recording" and "Record again" (confirmed when a take exists). Only "Use this recording" SHALL upload, with `uploadMedia` to `/api/student/media` (progress, cancel), then call `onAnswer({mediaId})`; `answerBody` sends `{mediaId}`, the type's `check` stops a send with no attached recording, and upload errors show under the recorder.

#### Scenario: web-item-voice-recording/R3-S1 Stopping shows the review with a player, the length and two actions
- **GIVEN** the recording state with a `MediaRecorder` fake whose `stop()` delivers chunks and a `stop` event, `URL.createObjectURL` stubbed, and a recorded time of 42 seconds from the faked clock (the floor of the elapsed seconds) (a component test; Playwright on `desktop-chromium` with the Chromium fake-device flags for the real element)
- **WHEN** the student presses "Stop"
- **THEN** the Panel shows "Your recording" («Ваша запись») (600) with `tabindex="-1"` and the focus, "Length 0:42" («Длительность 0:42») from the timer, a native `<audio controls preload="metadata">` whose `src` is the blob URL and whose `aria-label` is "Your recording", the primary button "Use this recording" («Использовать эту запись») and the secondary button "Record again" («Записать заново»), and the Stop button is gone
- **AND** the hidden polite region says "Recording stopped. 0:42 recorded." («Запись остановлена. Записано: 0:42.»), the player has no `autoplay` and no `loop`, the length is never read from the element's `duration` (a fake player reporting `Infinity` changes nothing), and the File that will be uploaded has the base type of the format chosen (`audio/webm` or `audio/mp4`) and a matching extension
- **AND** the value reported to the frame is `{pending: true}` from the press of "Record" on (R3-S12), so a stored `{mediaId}` is no longer the value
- **AND** no `beforeunload` or other leave guard is registered for the take (a reload loses it, as for every other answer type)

#### Scenario: web-item-voice-recording/R3-S2 "Use this recording" uploads the file with progress and a "Cancel"
- **GIVEN** the review with the upload held by a `FakeXhr` (Vitest) and by a routed `POST /api/student/media` (Playwright on the three projects, the fake's bytes a real valid WebM or MP4)
- **WHEN** the student presses "Use this recording" and the request reports 40 percent
- **THEN** exactly one multipart `POST` to `/api/student/media` with the part `file` and the CSRF header is sent; the Panel shows a `ProgressBar` at 40 percent with the percent, "Uploading the recording…" («Загрузка записи…»), the quiet button "Cancel" with the focus, "Use this recording" busy ("Uploading…", its width kept, `aria-busy="true"`) and "Record again" natively disabled
- **AND** the hidden polite region says "Uploading the recording…", the take stays playable, and the value reported to the frame is still `{pending: true}`

#### Scenario: web-item-voice-recording/R3-S3 Cancelling an upload returns to the review with no error
- **GIVEN** the uploading state of R3-S2
- **WHEN** the student presses "Cancel"
- **THEN** the request is aborted through the `AbortSignal` (the rejection is the abort reason, not an error), the Panel is the review again with no message, "Use this recording" is enabled and has the focus, and the value is still `{pending: true}`
- **AND** a second press of "Use this recording" sends a new request with the same take

#### Scenario: web-item-voice-recording/R3-S4 A finished upload attaches the recording and Send sends its `mediaId`
- **GIVEN** a logged-in student with a lesson holding a Voice recording item, the Chromium fake device on `desktop-chromium` (Playwright against the real backend), and on the phone projects the init-script fake with a real valid WebM or MP4 body
- **WHEN** the student records for 2 seconds, presses "Stop", "Use this recording" and then the frame's "Send"
- **THEN** the upload answers 201, the View calls `onAnswer({"mediaId": "<uuid>"})`, the Panel shows no player of its own and no "Use this recording": the review line "Your recording" (with the focus, not `<body>`), the neutral note "Recording attached to your answer." («Запись прикреплена к ответу.»), true before and after "Send", and "Record again"; the same text is written to the hidden polite region (R2-S7)
- **AND** "Send" sends one `PUT` whose body is exactly `{"mediaId": "<uuid>"}`, the answer is stored `unchecked`, and the frame shows the result line "Waiting for the teacher" («Ждёт проверки учителем») with the `clock` icon and the sent recording of R4-S1; the View draws no result line of its own
- **AND** after the 200 of that `PUT` the View is unchanged (the review line, the same note, "Record again", no player), so the page has one player only, the frame's "Sent recording", and no instruction in the View has become false
- **AND** the recording is never uploaded again by "Send" or by a retry

#### Scenario: web-item-voice-recording/R3-S5 Each upload error shows its message and fix under the recorder
- **GIVEN** the uploading state with the request answered, in separate runs, 413 `FILE_TOO_LARGE` with `limitBytes` 10485760, 413 with no `limitBytes`, 409 `MEDIA_QUOTA_EXCEEDED` (no `limitBytes`), 415, a network failure, 404 and 500 (Vitest with `FakeXhr`; Playwright with `page.route` for 413, 409 and 415 on `desktop-chromium`), in `en` and in `ru`
- **WHEN** the response arrives
- **THEN** the Panel keeps the review (player, length, both buttons) and shows under the buttons a danger `StatusMessage` with `role="alert"` and the alert icon, the buttons not moving: 413 "The recording is larger than 10 MB. Record again and keep it shorter." (with no limit: "The recording is too large. Record again and keep it shorter."), 409 "There is no space left for your answer files. Tell your teacher.", 415 "This browser's recording format is not accepted. Record again, or open the lesson in another browser.", network "The connection was lost. The recording was not uploaded. Press “Use this recording” to try again.", 404 "This lesson is closed or no longer available to you. Reload the page to see what changed.", other "The recording could not be uploaded. Press “Use this recording” to try again." (Russian in design.md "Copy")
- **AND** focus is on "Use this recording", the control that started the request, and the value is still `{pending: true}`
- **AND** the message offers only the fix that applies (Record again, or Use this recording again, never a second "Try again"), no client size limit constant exists, and the server's `limitBytes` is the only number shown

#### Scenario: web-item-voice-recording/R3-S6 Send with no attached recording is stopped and marks the recorder
- **GIVEN** a Voice recording item inside the answer frame, in separate runs with no take, a take in review (value `{pending: true}`), an upload running, and a stored answer `{mediaId}` with no new take (a component test; Playwright on `desktop-chromium` for the focus)
- **WHEN** the student presses the frame's "Send" in the first three runs and in the fourth
- **THEN** in the first run the type's `check` returns `{0: ['REQUIRED']}`, in the second and third `{0: ['NOT_ATTACHED']}`, no `PUT` is sent, the recorder shows under itself "Record your answer, then press “Use this recording”." («Запишите ответ и нажмите «Использовать эту запись».») or "Press “Use this recording” to attach your recording, then send." («Нажмите «Использовать эту запись», чтобы прикрепить запись, затем отправьте ответ.») (in the asking and recording states R3-S12), the recorder's main control (the state's primary button; the upload's quiet "Cancel" while uploading, because the busy "Use this recording" cannot take focus; the recorder's group with `tabindex="-1"` in the not-supported state) has `aria-invalid="true"` and the frame moves focus to it
- **AND** in the fourth run `check` returns nothing and one `PUT` with the stored `mediaId` is sent; "Send" while a recording is asked for or runs is R3-S12
- **AND** the mark and its message leave at the student's next recorder action (Record, Use this recording, Record again, Cancel), and `answerBody` never sends `{pending: true}`

#### Scenario: web-item-voice-recording/R3-S7 "Record again" asks first and discards only on confirmation
- **GIVEN** the review (and in another run the attached state; "Record again" is disabled while an upload runs, R3-S2), in `en` and `ru`, with the Dialog pattern of `RestartDialog` (a component test; Playwright on `desktop-chromium` for the focus)
- **WHEN** the student presses "Record again" and then presses "Keep recording"; and in another run presses "Record again" and Escape; and in a third presses "Record again" and "Discard and record again"
- **THEN** a native `<dialog>` titled "Record again?" («Записать заново?») opens with the text "This recording is removed from the page. A recording you already sent stays until you send a new one." («Эта запись будет удалена со страницы. Уже отправленная запись останется, пока вы не отправите новую.») and the buttons "Keep recording" («Оставить запись»), first, secondary and focused, and the danger "Discard and record again" («Удалить и записать заново»)
- **AND** "Keep recording" and Escape close it, keep the take and its upload state, and return focus to "Record again"
- **AND** the discard goes to the ready state with focus on "Record" and no recording started, the blob URL is revoked, the View calls `onAnswer(null)` so a stale `mediaId` is never sent, and the recorder starts only after a new press of "Record"
- **AND** in the ready state with only a stored recording "Record" starts without any confirmation

#### Scenario: web-item-voice-recording/R3-S8 A new take is uploaded again, and a failed `PUT` retries the same file
- **GIVEN** a student who recorded, used the recording and saw the attached state, with the real backend on `desktop-chromium` (Playwright), and in a second run the first `PUT` answered 500 by `page.route`
- **WHEN** the student presses "Record again", confirms, records a second take, presses "Use this recording" and "Send"; in the second run presses "Send" twice
- **THEN** the second upload is a new request with a new file, the `PUT` carries the second `mediaId`, and after the reload the item shows the sent recording of the second take, whose `mediaId` is the one of the second `PUT`
- **AND** in the second run the frame's banner shows after the 500, the retry sends the same `mediaId` with no new upload request, and the retake after "Record again" never sends the first `mediaId`

#### Scenario: web-item-voice-recording/R3-S9 A rejected `mediaId` shows the frame's banner and "Record again" recovers
- **GIVEN** the attached state and the `PUT` answered 400 `VALIDATION_FAILED` at `mediaId` `INVALID_FORMAT` (a stale or foreign file), by `page.route` (Playwright) and in a component test over the frame
- **WHEN** the student presses "Send"
- **THEN** the frame shows its generic banner "The answer could not be sent. Try again." (the frame, `api/studentLessons.ts` and `web-student-content` are not changed), the View keeps its state and the recording
- **AND** pressing "Send" again fails the same way, and "Record again", a new take and "Use this recording" make a new `mediaId` that the next "Send" accepts

#### Scenario: web-item-voice-recording/R3-S10 The review, the upload and the errors fit 360 CSS px in both languages
- **GIVEN** the lesson page at 360 CSS px, in `en` and in `ru`, with the init-script fake and a held upload, on `desktop-chromium`, `phone-chrome` and `phone-safari` (Playwright)
- **WHEN** the student reaches the review, the uploading state, each error of R3-S5, the attached state and the open confirmation
- **THEN** the page has no horizontal scroll, the player is `inline-size: 100%` inside the Panel, the buttons wrap or fill the width inside the viewport, the dialog fits at `--dialog-width` and its buttons stack, and nothing is clipped
- **AND** every control is reachable and operable by keyboard, the dialog's focus order is "Keep recording", "Discard and record again", and the `<audio>` shows its native controls (on `phone-safari` the test reads the `src` and the controls, not the playback)

#### Scenario: web-item-voice-recording/R3-S11 The strings of the type exist in English and Russian
- **GIVEN** `en.json`, `ru.json` and the copy table of design.md "Copy" (a unit test)
- **WHEN** every key under `items.voiceRecording.*` and `items.placeholder.voice-recording` is read in each language
- **THEN** each key is present in both bundles with a non-empty text, every message ends with a full stop (the labels and buttons excepted), the Russian plural keys of the time words have the forms `one`, `few`, `many` and `other`, the Russian texts use «» quotes and U+00A0 between a number and its unit, and the quoted button names are taken from `ui.tryAgain` and `items.voiceRecording.use`, so they never drift

#### Scenario: web-item-voice-recording/R3-S12 Send while a recording is asked for or runs is stopped, and a recorder that gives up hands back the stored answer
- **GIVEN** a Voice recording item inside the answer frame with a stored answer `{mediaId: S}` and, in the last runs, with no stored answer, a `MediaRecorder` fake and a `getUserMedia` the test settles (a component test over `LessonItemView`)
- **WHEN** the student presses "Record" and then the frame's "Send" while `getUserMedia` is pending (asking), in a second run after the stream is granted (recording), and in other runs presses "Cancel" in the asking state, or `getUserMedia` rejects (`NotAllowedError`, then `NotFoundError`), or the recorder throws at its construction (R2-S5), and then "Send"
- **THEN** the View reports `onAnswer({pending: true})` at the press of "Record", `check` returns `{0: ['NOT_ATTACHED']}` in the asking and the recording state, no `PUT` is sent and the stored `mediaId` is not sent, the recorder shows under itself "Finish the recording first." («Сначала завершите запись.»), and the main control of the current state, "Cancel" in asking and "Stop" in recording, has `aria-invalid="true"` and the focus the frame moves to it
- **AND** whenever the View returns to the ready or an error state with no local take (Cancel, the denied state, the no-microphone state, a thrown recorder) it reports `onAnswer(<the answer the View was mounted with>)` if no confirmed "Record again" happened since mount, so `check` returns nothing and "Send" sends the stored `mediaId` S in the stored runs and `{0: ['REQUIRED']}` in the runs with no stored answer
- **AND** a confirmed "Record again" (R3-S7) reports `onAnswer(null)` as before and also clears the remembered mounted answer, so in a run with the stored answer S that presses "Record again", confirms, presses "Record", then "Cancel" (or is denied, or has no microphone) and "Send", every later return to ready reports `null` and `check` returns `{0: ['REQUIRED']}`, never S
- **AND** the mark and its message leave at the student's next recorder action

### Requirement: R4 A stored recording is played from the lesson page and from the teacher's results

The type's `AnswerResult` SHALL be a read-only native audio player for a stored answer `{mediaId}` (`GET /api/media/{id}`), drawing nothing for any other answer, depending on its props only and importable outside the lesson page. The student's page shows it after a reload, and the teacher's results page mounts it through `AnswerResultItem`. The result is always `unchecked`, "Waiting for the teacher" with `clock`.

#### Scenario: web-item-voice-recording/R4-S1 `AnswerResult` plays a stored recording and draws nothing else
- **GIVEN** the entry's `AnswerResult` mounted alone, with no frame, router or student context (a component test), with the answers `{"mediaId": "0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70"}`, `null`, `"text"`, `{}`, `{"mediaId": 5}`, `{"mediaId": "../x"}`, `{"mediaId": "0B8C0F43-6A56-4A39-9D0E-2A3C4D5E6F70"}` and `[]`
- **WHEN** it is rendered with each, with `marks` and `acceptedAnswers` `null` and `lang` `en`, and in a second run `ru`
- **THEN** the first answer gives a group named by the visible label "Sent recording" («Отправленная запись») (600) over a native `<audio controls preload="metadata" src="/api/media/0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70">` with `aria-label` "Sent recording", no `autoplay`, no `loop`, and no result line, no mark and no comment of its own
- **AND** every other answer, including a non-canonical (uppercase) UUID, renders nothing (`null`), never throws, and the file name is shown nowhere
- **AND** it has no `error` listener, no message and no retry: a file that cannot be loaded shows the browser's own failed player only
- **AND** the component is exported so that the teacher's results page (#495) and the answer-checking pages of milestone 03 (#481) mount it with only these props

#### Scenario: web-item-voice-recording/R4-S2 After a send and a reload the student hears the sent recording and may send a new one
- **GIVEN** a student who sent a recording (Playwright against the real backend on `desktop-chromium` with the Chromium fake device; on the phone projects the init-script fake)
- **WHEN** the student reloads the lesson page, reads the item, presses "Record" and records a second take, uses it and sends it
- **THEN** after the reload the item shows the View in the ready state with the note "You already sent a recording. A new one replaces it.", and under it the frame's result: the line "Waiting for the teacher" with `clock`, then the group "Sent recording" with the player whose `src` is `/api/media/<mediaId>` and which the browser may seek by `Range` (the request answers 200 or 206)
- **AND** pressing "Send" on the stored answer sends the same `mediaId` again and is accepted; the new take replaces the stored one after its send, and after the reload the page shows one recording, the new one
- **AND** "Answer again" of the frame returns the View to the ready state with no stored note

#### Scenario: web-item-voice-recording/R4-S3 The teacher's results page plays the student's recording
- **GIVEN** a teacher viewing the results of a student who sent a Voice recording answer, with the answers response mocked in a component test of `AnswerResultItem` and `StudentResultsPage`, and against the real backend on `desktop-chromium` (Playwright)
- **WHEN** the results page is shown
- **THEN** the item is an `h2` (the snapshot title, else "Voice recording" / «Запись голоса»), the result line "Waiting for the teacher", and under them the group "Sent recording" with the player of R4-S1, in the teacher's course language; the teacher's request for the file with `Range` is answered 200 or 206
- **AND** an answer that is not `{mediaId}` leaves the heading and the result line only, and a failing `AnswerResult` leaves them too (the item boundary), as web-course-students R6 says
- **AND** the page, `AnswerResultItem` and their requests are unchanged by this change: the type is mounted by being registered

#### Scenario: web-item-voice-recording/R4-S4 The result of a Voice recording item is always "Waiting for the teacher"
- **GIVEN** the answer frame over a Voice recording item and a stored entry `{result: "unchecked", answer: {mediaId}, submittedAt, itemChanged: false}` (a component test), and in a second run the same with `itemChanged: true`
- **WHEN** the lesson page is shown
- **THEN** the frame shows the result line "Waiting for the teacher" (`clock`, neutral, icon and word) and the player of R4-S1, and no "right" or "not quite" line is ever shown for this type
- **AND** with `itemChanged` the frame shows its own "item changed" status and the result line and draws no `AnswerResult`; the View stays in the ready state with the stored note

#### Scenario: web-item-voice-recording/R4-S5 The result view fits 360 CSS px in both languages
- **GIVEN** the lesson page at 360 CSS px, in `en` and in `ru`, with a stored recording, and the teacher's results page at 360 CSS px (Playwright on `desktop-chromium`, `phone-chrome` and `phone-safari`)
- **WHEN** the pages are shown
- **THEN** the player is full width, capped at `--content-width` on wider screens, the label wraps between words, and neither page has a horizontal scroll
- **AND** the player's native controls are reachable by Tab and operable by keyboard
