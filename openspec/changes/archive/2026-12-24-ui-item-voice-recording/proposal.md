# Voice recording item: editor, recorder and result view

## Clarifications

Unattended run (orchestrator mode). The issue's Scope, Contract and Decisions (#479) are the engineer's own and win over any point below. No question was put to the engineer; every point below was decided without an answer, as marked. The sources are `.agents/reports/ui-item-voice-recording/clarify.md` (D1 to D19) and `frontend-researcher-1.md`; where the researcher's recommendation differs from D7 to D19, the decision wins.

### The engineer's written decisions (issue #479, "Scope", "Contract", "Decisions")

- The teacher adds a Voice recording item and edits a prompt (Markdown, required, up to 20000), an optional text to read aloud (up to 20000, rendered like the prompt) and the time limit in seconds (a whole number 1 to 180, hint "up to 3 minutes"); a 400 puts each message at `payload.prompt|text|timeLimitSeconds`. The preview shows the prompt, the text, the limit and a disabled "Record" button with a note that students record here.
- The student recorder shows one state with its own text and one next action: not supported, ready ("Record"), asking permission, permission denied ("Try again" and how to allow the microphone), no microphone found, recording (elapsed and remaining time, "Stop"; the remaining time is announced every 30 seconds and at 10 seconds, not every second), stopped by the time limit (the recording is kept), recorded (review).
- Review: playback of the take (`<audio controls>` on a blob URL), "Record again" (the earlier take is discarded after a confirmation if it was not sent) or "Use this recording": it uploads the file to `POST /api/student/media` with `uploadMedia` (progress, cancel; format by `MediaRecorder.isTypeSupported`: `audio/webm;codecs=opus` first, then `audio/mp4`, else the "not supported" state) and then calls `onAnswer({mediaId})`; the PUT is the send button of the answer frame of #135, not duplicated here; a failed PUT is retried by the frame's send with the same `mediaId`, no new upload; a take recorded after an upload is uploaded again.
- Errors under the recorder: 413 `FILE_TOO_LARGE`, 409 `MEDIA_QUOTA_EXCEEDED`, 415, network, 404, each with the offered fix; the result after a send is "Waiting for the teacher" (icon `clock`, `unchecked`); after a reload the student plays the sent recording and may send a new one that replaces it.
- Result view (the registry's `AnswerResult`): a read-only audio player for a stored `{mediaId}` (`GET /api/media/{id}`), shown by the student's lesson after a reload and by the teacher's results page (#138); the teacher's verdict and comment are #297, #421, #481, #482.
- Payload `{prompt, text?, timeLimitSeconds}`; one registry entry (`Editor`, `project`, `View`, `answerBody`, `check`, `AnswerResult`); `initialPayload(lang)` is `{prompt: <items.placeholder.voice-recording>, timeLimitSeconds: 60}`, so a pick creates the item at once like Theory. The recording is never uploaded without "Use this recording". The result is always `unchecked`. The student path has no client size limit constant: the server's `FILE_TOO_LARGE` (with `limitBytes`) and `MEDIA_QUOTA_EXCEEDED` are authoritative. Every control works by keyboard; no horizontal scroll at 360 CSS px; strings in `en` and `ru`.
- Size: 4 requirements: R1 editor and preview, R2 recorder states, R3 review, upload and errors, R4 result view (student reload and teacher).

### Decided by the main agent on the engineer's delegation (unattended run)

Each point below is "decided by the main agent on the engineer's delegation (unattended run)". The numbers are those of `clarify.md`. No stop-list item arose: `web-media`, `web-student-content` and the answer frame are unchanged, no token or icon is added, nothing under `.agents/design/` is edited, no dependency is added.

**Engineer must look: D5, D10, D1, D13 and F1.**

- **D5 `web-course-students` R6 (modified).** Its scenarios R6-S2 and R6-S4 use `voice-recording` as "a registered catalogue code with no registry entry"; once this change registers the entry that is false. R6 is copied whole from `main` and `voice-recording` is replaced by `photo-answer` (still in the catalogue with no entry) in its scenarios; nothing else changes in R6. The tests `ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx` and `e2e/studentResults.spec.ts` swap that fixture code: each is a changed existing test whose assertions and THEN stay (a run decision). Open PR #999 modifies R3, R4 and R5 only. Undo: none short of dropping the entry; a later issue that registers `photo-answer` needs another unregistered code.
- **D10 The "Record again" confirmation.** The issue says "after a confirmation if it was not sent"; the View has no "sent" signal. The confirmation shows whenever the View holds a local take (recorded, attached or uploading): a recording already sent stays on the server until a new one is sent, so a local take is always "not sent" in that sense, and the dialog says so. A stored (sent) recording shown after a reload is replaced by recording again with no confirmation. Undo: pass a "sent" flag from the frame (a frame change, not here).
- **D1 Fake-based coverage and live checks.** The issue says a real recording on an iPhone and in Firefox is "checked by hand and recorded in the PR's Proofs". Here the record, upload and send flow runs on `desktop-chromium` with the Chromium fake-device flags, the phone projects and every state the flags cannot reach run on one init-script fake of `MediaRecorder` and `getUserMedia` that delivers a real valid WebM or MP4, and the real recordings (Chrome, iPhone Safari, Firefox), the real permission prompt and a denied permission are live-check items for the engineer in the PR's Live check block, never test claims and not a Proofs entry. Undo: the engineer records the hand checks in Proofs.
- **D13 A stale `mediaId`.** A 400 at `mediaId` (a file removed by media-cleanup, or linked elsewhere) shows the frame's generic banner "The answer could not be sent. Try again."; `api/studentLessons.ts` and `web-student-content` are not changed, so a precise message is not possible. Recovery is "Record again" and a new "Use this recording". A follow-up is filed after the PR is opened unless an existing issue covers it.
- **D2 Formats.** `audio/webm;codecs=opus`, then `audio/mp4`, else the not-supported state; no extra `audio/webm` try; no `audioBitsPerSecond`. The `File` has the base type of the chosen format and a matching extension (`recording.webm`, `recording.mp4`).
- **D3, D12 Send without an attached recording.** The View's answer value is `null` (no take), `{pending: true}` (from the press of "Record": asking, recording, a local take not attached, or uploading; never sent) or `{mediaId}` (attached or stored). `check` returns `REQUIRED` for `null` or nothing and `NOT_ATTACHED` for `{pending: true}`; the View shows the message under the recorder and marks its current main control `aria-invalid`, which the frame focuses. `answerBody` is `value => ({mediaId: value.mediaId})`. After "Record again" the View calls `onAnswer(null)`, so a stale `mediaId` is never sent (F4 below for the rest).
- **D4 / D6 Frame and API untouched.** `uploadMedia` is called directly with a type-local constant `/api/student/media`; the frame, `api/studentLessons.ts`, `ui/MediaUpload.tsx` and `web-media` are not changed.
- **D7 One primary per group.** The recorder's next action is the primary button of its own `Panel` in every state; the frame's "Send" stays as the frame draws it, a separate group.
- **D8 No pulse.** The recording line is a microphone icon, the word "Recording" and the ticking timer; no animation, so no new duration token.
- **D9 No icons on Record and Stop.** Their text only (design-code "Button roles").
- **D11 After the confirmation** the recorder goes to ready; the microphone is not requested again until "Record" is pressed.
- **D14 Cancel and unknown errors.** "Cancel" in the asking state returns to ready (the permission promise may never settle). `NotAllowedError` and `SecurityError` give the denied state; every other `getUserMedia` error the no-microphone state (its text covers "not found or not available"). A track that ends or a recorder error during a recording keeps what was recorded (the review) when data arrived, else shows the no-microphone state.
- **D15 The time-limit input** is `--answer-width` wide (an existing token).
- **D16 No leave guard** for an unsent take, as for every other answer type.
- **D17 A stored recording that cannot be loaded** shows the browser's own failed player only, as Audio does.
- **D18 Two Voice recording items on a page** are independent; no coordination, a second tab is out of scope.
- **D19 `FRONTEND_CAPABILITIES` and the placeholder.** `web-item-voice-recording` is added to `scripts/check-scenario-coverage.sh` in the code phase; `items.placeholder.voice-recording` is added in `en` and `ru`.
- **D20 Modified requirements.** `web-content-items` R2, R7, R12 and R13 are copied whole from `main` with Voice recording added (the eighteenth type, the first and only one of the fifth group "Recorded answers" in the registry), one new scenario each in R2 (R2-S32) and R7 (R7-S19); R2's list "(Theory and Written answer)" moves into R2-S32 so that the requirement stays under 500 characters. R1, R14, R15 and R21 of that capability, `web-content-structure`, `web-homework` (open PR #987), and `web-course-students` R3, R4 and R5 (open PR #999) are not modified.

### Fix round 1: the findings of `frontend-spec-critic-1` (F1 to F11)

Each is "decided by the main agent on the engineer's delegation (unattended run)"; the source is the section "frontend-spec-critic-1 ... decisions for the fix round" of `clarify.md` and `.agents/reports/ui-item-voice-recording/frontend-spec-critic-1.md`.

- **F1 Modified requirements for "Picture labels as the last entry".** `web-item-word-box` R4, `web-item-sort` R4, `web-item-image` R1 and `web-item-audio` R1 are MODIFIED, each copied whole from `main`, changing only the text that names "Picture labels" as the last entry of the picker to "Voice recording" (for sort and word-box the Tab-order tail of web-content-items R2-S20 as this change modifies it). Their tests (`items/wordBox/registered.test.tsx`, `items/sort/registered.test.tsx`, `items/image/entry.test.tsx`, `items/audio/entry.test.tsx`) change the expected last entry only; the THEN follows the MODIFIED scenario. No open PR touches these four capabilities (#1013 touches `web-item-numeric` only). Engineer must look (changed approved tests).
- **F2 The attached state.** No player of its own (one player at a time): the neutral note "Recording attached to your answer." (true before and after Send) and "Record again"; after the 200 the frame's result line and `AnswerResult` show the sent recording (R3-S4).
- **F3 Unmount.** A running upload is aborted on unmount (the frame's "Answer again" remount) and `onAnswer` is never called after unmount; a Vitest scenario (R2-S10). The same scenario covers a `getUserMedia` that settles after the unmount (the stream is stopped, nothing starts).
- **F4 The value while recording.** The View remembers the answer it was mounted with, reports `{pending: true}` at the press of "Record", and reports the mounted answer whenever it returns to ready with no local take (Cancel, denied, no microphone, a thrown recorder) unless a confirmed "Record again" happened since mount (F12); NOT_ATTACHED fits every pending sub-state and the focus goes to the current state's main control (R3-S12).
- **F5 The time-limit input.** The inputs 0, 1, 180, 181, spaces, a minus sign, a very long digit string and non-ASCII digits each have a stated result (R1-S9).
- **F6 Time rounding and test determinism.** Elapsed and remaining are `m:ss` of whole seconds (the floor of the elapsed time; remaining is the limit minus it); the real-recorder Chromium run asserts the state and the `m:ss` pattern only, exact times run under the fake with `page.clock`; the Chromium-flag `describe` is skipped on the phone projects (R2-S6 to R2-S8, R3-S1).
- **F7 Live regions.** Every polite text goes through the always-rendered `LiveStatus`, set to the empty string and written in a later task; a `MutationObserver` proves the clear (R2-S7); the notes of states 3, 7 and 8b are plain visible text; LC7 is widened.
- **F8 Existing tests.** `items/free-text/registered.test.tsx` and `ui/ItemPicker.test.tsx:786` join the list of design.md "Existing tests this change edits"; `ui/confirmationDialogs.test.tsx` and `pages/StudentLessonPage.test.tsx` are to be checked by grep.
- **F9 A throwing recorder.** An exception from `new MediaRecorder` or `start()` after a granted stream stops the tracks and shows the no-microphone state (R2-S5).
- **F10 No backend clause.** The clause "the backend deleted the old file" is dropped from the UI scenario R3-S8 (backend behaviour, item-voice-recording spec).
- **F11 Shots and live checks.** Two shots are added (a stored recording in the ready state, the interrupted note) and LC4 and LC8 to LC13 name the route and the account.

### Code phase decisions (unattended run)

Each is "decided by the main agent on the engineer's delegation (unattended run)"; the change-orchestrator decided under the unattended rules. Format: question, choice, reason, undo.

- **C1** Chromium fake-device tests: own file `e2e/itemVoiceRecordingDevice.spec.ts`; Playwright refuses `test.use({launchOptions})` in a describe; undo: a project-level launch option.
- **C2** `ui/ErrorWithRetry` gets an additive `disabled` prop; the busy retry needs it; undo: a local button.
- **C4** The changed existing test `e2e/items.spec.ts` R2-S4: its last step asserts the create POST with type `voice-recording` instead of the Picture labels draft group; the placement THEN stays proven by `ui/pickerPlacement.test.ts`; checked by `.agents/reports/ui-item-voice-recording/reviewer-1.md` (0 findings); undo: restore the step.
- **C5** `ui/Button` gets additive `ariaInvalid`/`ariaDescribedBy`, `ui/ErrorWithRetry` `invalid`/`describedBy`; the frame focuses `[aria-invalid="true"]`; undo: set them by a ref.
- **C6** The key `uploadingButton` ("Uploading…" / «Загрузка…») is the busy label of "Use this recording" (R3-S2); undo: reuse `uploading`.
- **C7** A divider border on the "Read aloud" box so it shows inside the sunken preview; undo: drop it.
- **C8** While uploading the aria-invalid mark and the focus go to the upload's quiet "Cancel" (the busy "Use this recording" cannot take focus); R3-S6, design.md decision 6; undo: mark the busy button.
- **C10** D13's follow-up is the existing issue #701; undo: file a new issue.
- **C11 (code-gate F8a)** "Record again" is disabled while an upload runs (R3-S2), so R3-S7 has no uploading run and no abort on discard; the unmount abort (R2-S10) is the only abort path; undo: allow it and abort on discard.
- **C12 (code-gate F6)** "Record" and the recorder's buttons keep their own width and wrap at 360 px (web-client R27-S9 keeps `fullWidth` for the lone submit of three pages); undo: `fullWidth` on a phone.
- **C13 (code-gate F7)** The neutral notes are a roleless local `<p>` styled like the neutral `StatusMessage`, so `LiveStatus` stays the only announcer; undo: a `StatusMessage` option with no status role.
- **C14 (code-gate F2)** The uploading-run message "Press “Use this recording” to attach your recording, then send." is kept on purpose: the busy button is that same "Use this recording" (labelled "Uploading…"), and the mark and message leave when the upload ends (R3-S6); undo: a separate uploading text.
- **Also** Russian genitive duration keys after «до» (code-gate F1); the student View follows reading 2 (code-gate F5); the preview's gap is `--space-group` (visual F2, code only); the shot `rec-send-active.png` (visual F4).
- **C15** Shot list item 6 is two shots: `editor-errors` shows the client check (blank task, limit 0), `editor-errors-too-long` the text TOO_LONG from the real backend 400, because the client blocks Save on a blank task; undo: one mocked-400 shot.
- **C16** origin/main merged at the engineer's request after PR #1028 landed (merge commit 69cb2b325): in `ui/Button.tsx` one `ariaDescribedBy` plus this change's `ariaInvalid`, in `Button.test.tsx` both tests; main changed no requirement this change modifies.

### Readings where the issue and the log are silent (not decisions; each is one line to change)

1. The outline row text is the first non-blank line of the prompt as written (as Written answer); with a blank prompt the row shows the type name alone.
2. `project` drops a `timeLimitSeconds` that is not an integer from 1 to 180 and a blank `text`; a View with no usable limit shows no limit line and, as in the preview, no usable "Record" (the backend always sends a valid limit).
3. While the frame's PUT runs (`disabled`), "Record", "Try again", "Use this recording" and "Record again" are disabled; "Stop" and "Cancel" stay enabled, so a take in progress is not lost.
4. A track that ends or a recorder error with no data shows the no-microphone state (text and "Try again") where D14 says "ready with the no-microphone text"; the ready state has "Record" as its action, and the no-microphone state is the same offer with the text. One line to change.
5. A stored `{mediaId}` shown after a reload is not played by the View itself, only by the frame's `AnswerResult`; when the item changed after the answer (`itemChanged`) the frame draws no `AnswerResult`, so the student sees only the note "You already sent a recording" with no player. Open point for the engineer; undo: add a player to the View's stored note.
6. The error texts under the recorder are the type's own (`items.voiceRecording.errors.*`), not the generic `media.upload.*` texts, because the fix differs (record again, not choose another file).
7. The time shown on the screen is `m:ss`; the announced time is in words ("1 minute 30 seconds left").


### Fix round 2: the findings of `frontend-spec-critic-2` (F12, F13)

Each is "decided by the main agent on the engineer's delegation (unattended run)"; the source is the section "frontend-spec-critic-2 ... decisions" of `clarify.md`.

- **F12 A confirmed "Record again" clears the remembered mounted answer.** Later returns to ready (Cancel, denied, no microphone, a thrown recorder) report `null`; the mounted answer is handed back only if no confirmed discard happened since mount. Test: discard, Record, Cancel, Send gives REQUIRED (R3-S12).
- **F13 A separate NOT_ATTACHED text for the asking and recording states.** en "Finish the recording first.", ru «Сначала завершите запись.»; the review and uploading text stays (R3-S11, R3-S12).

## Research

Three angles, decided by the orchestrator in an unattended run. `frontend-researcher-1` (`.agents/reports/ui-item-voice-recording/frontend-researcher-1.md`): the whole UI of the type, the state table, the copy, the visual plan, the shot list and the live-check items. `researcher` (code): the registry contract for an answerable type, the answer frame, `uploadMedia`, the archived Audio and Image changes, the existing tests that change and the last scenario IDs; the result is in `clarify.md` (the backend, `web-media`, `web-student-content` and the frame need no change; `web-course-students` R6 does, D5). `researcher` (web): the `MediaRecorder` and `getUserMedia` behaviour across Chromium, Firefox and WebKit and the Playwright fake-device options; the result is in `clarify.md` (the init-script fake for WebKit, the Chromium flags per file, `page.clock`). No open PR modifies `web-content-items` R2, R7, R12 or R13 or `web-media` (checked before this commit: `origin/main` has not moved since the branch).

## Why

The backend type `voice-recording` (#232), the upload (#476, #546), the catalogue (#545), the student lesson and its answer frame (#135) are done, but no teacher can add a speaking item and no student can answer one by voice (#479).

## What Changes

- The registry entry `voice-recording` (eighteenth, appended last in `ITEM_TYPES`; group "Recorded answers"): `initialPayload`, `outlineText`, Editor, `project`, View, `answerBody`, `check` and `AnswerResult`; no `draftPayload`, no `draftFocus`.
- The Editor: Task, Text to read aloud (optional), Time limit in seconds, the check and the messages of a 400; the preview with a disabled "Record".
- The View: the recorder state machine (not supported, ready, asking, denied, no microphone, recording, stopped by the limit, review, uploading, attached, upload error, the "Record again" confirmation), the remaining time announced every 30 seconds and at 10 seconds.
- The `AnswerResult`: the read-only player of the stored recording, exported for the milestone 03 pages.
- `web-course-students` R6 gets another fixture code in its scenarios (D5); the strings in `en` and `ru`; no new token, icon or dependency; no `.agents/design/` edit.

## Capabilities

### New Capabilities

- `web-item-voice-recording`: R1 editor and preview; R2 recorder states; R3 review, upload and errors; R4 result view for the student after a reload and for the teacher.

### Modified Capabilities

- `web-content-items`: R2 (S2, S4, S9, S19, S20, S21 the entry, the fifth group, the counts and the Tab order; S32 new), R7 (S1 the lists; S19 new), R12 (S6, S9) and R13 (S4), each copied whole from `main` with Voice recording added.
- `web-course-students`: R6 (S2, S4) only, the fixture code `voice-recording` becomes `photo-answer` (D5).
- `web-item-word-box` R4 (S1), `web-item-sort` R4 (S1), `web-item-image` R1 (S1) and `web-item-audio` R1 (S1): each copied whole from `main`, only the text naming "Picture labels" as the last entry of the picker changes to "Voice recording" (F1).

`web-media`, `web-student-content`, `web-homework`, `web-content-items` R1, R14, R15 and R21, `web-item-label-pictures` and `web-client` are not modified.

## Impact

Frontend only, no backend, API, migration or dependency change.

- New: `frontend/src/items/voice-recording/` with its tests, `frontend/e2e/itemVoiceRecording.spec.ts` and its init-script fake (a helper under `frontend/e2e/`).
- Changed: `items/registry.ts` (the entry), the `en` and `ru` bundles, `scripts/check-scenario-coverage.sh`; existing tests that count or list the types, assert the picker's last entry (F1) or use `voice-recording` as the unregistered code change as in design.md "Existing tests this change edits".

## Out of scope

- Any backend, `web-media`, frame or `api/studentLessons.ts` change; a precise message for a 400 at `mediaId` (D13); a leave guard for an unsent take (D16); a pulsing indicator (D8); a measured duration, a download or a speed control; the teacher's verdict, comment and marks (#297, #421, #481, #482); the lesson preview page's own recorder (it shows the disabled one); coordination of two recorders or a second tab (D18); a player inside the View for a stored recording (reading 5); photo answers.
