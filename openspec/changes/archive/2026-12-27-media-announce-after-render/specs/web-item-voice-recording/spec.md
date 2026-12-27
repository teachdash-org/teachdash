# Spec Delta

## MODIFIED Requirements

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
