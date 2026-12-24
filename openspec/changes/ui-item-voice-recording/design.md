# Design: Voice recording item

## Context

The registry (`items/registry.ts`, 17 entries ending `image`, `audio`), the catalogue row `voice-recording` (group "Recorded answers", icon `tVoiceRecording`, names and description, #545), the answer frame (`ui/AnswerFrame.tsx`, #135), `uploadMedia` (`api/media.ts`, #476), the media read `GET /api/media/{id}` with `Range`, Caddy's CSP `media-src 'self' blob:` (#546) and the backend type (item-voice-recording R1, R2: payload `{prompt, text?, timeLimitSeconds}`, answer `{mediaId}`, result always `unchecked`) exist. A type is answerable when its entry has an `AnswerResult` (`ui/LessonItemView.tsx`): the frame then draws the View in a `<form>`, its own "Send", the result line, the `AnswerResult` and "Answer again". The frame's `value` starts as the stored answer, `onAnswer` sets it, only `entry.check(value, content)` can stop a send, unit errors reach the View as `errors` and the frame focuses `[aria-invalid="true"]`. A 400 at `mediaId` is not mapped by `answerProblem` (only `answer` and `answer[n]`), so it shows the generic banner. `AnswerResultItem` mounts `AnswerResult` on the teacher's results page, as the student page does. Closest twins: `items/free-text/` (Editor with a check, a controlled View, `AnswerResult`) and `items/audio/` (catalogue parts, `<audio controls>`). See proposal.md "Why".

## Goals / Non-Goals

Goals: the eighteenth entry with its Editor, recorder View and `AnswerResult` as the specs say. Non-goals: proposal.md "Out of scope"; any change of the frame, `api/studentLessons.ts`, `ui/MediaUpload.tsx`, `web-media`, `web-student-content`, tokens, icons, `Content` and `.agents/design/`.

## Decisions to check (for the PR)

Each point is "decided by the main agent on the engineer's delegation (unattended run)" (proposal.md "Clarifications"). Numbers are those of `clarify.md`.

### Engineer must look

- **D5 `web-course-students` R6 and its tests.** Question: R6-S2 and R6-S4 use `voice-recording` as the code with no registry entry; the entry now exists. Options: (a) modify R6 and the three tests to use `photo-answer`; (b) leave R6 and add an `unregistered` fixture by another way. Choice: (a). Reason: `photo-answer` is the only catalogue code left with no entry, so the scenarios keep their meaning with no other change; R6 is copied whole, only the code and its catalogue name ("Photo answer", «Ответ фотографией») change. The tests `ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx` and `e2e/studentResults.spec.ts` are changed existing tests: only the fixture code and the expected catalogue name change, no assertion is dropped and no THEN changes (a run decision). Undo: none short of dropping the entry; when `photo-answer` is registered later, those scenarios need another unregistered code, a change of that later issue.
- **D10 "Record again" confirmation.** Question: the issue says "after a confirmation if it was not sent"; the View has no "sent" signal. Options: (a) confirm whenever the View holds a local take (recorded, attached, uploading); (b) pass a "sent" flag from the frame. Choice: (a). Reason: a recording already sent stays on the server until a new one is sent, so any local take is "not sent"; (b) changes the frame. A stored recording shown after a reload is replaced with no confirmation. Undo: add the flag in a frame change and confirm only without it.
- **D1 Coverage by fakes, the real recordings by hand.** Question: the issue asks for a real recording on an iPhone and in Firefox "checked by hand and recorded in the PR's Proofs". Options: (a) fakes for every state, real recordings as live-check items; (b) a Proofs entry for the real recordings. Choice: (a). Reason: an agent cannot record on a device or answer a real permission prompt; a fake is not a proof of them, so they are never test claims. The record, upload and send flow runs on `desktop-chromium` with the fake-device flags and the real backend; the phone projects and the states the flags cannot reach use the init-script fake with a real valid WebM or MP4 body. Undo: the engineer moves LC1 to LC6 into Proofs.
- **D13 A stale `mediaId`.** Question: a 400 at `mediaId` shows the frame's generic banner and every retry fails. Options: (a) accept the generic banner, recover by "Record again"; (b) map `mediaId` to unit 0 in `answerProblem` (a change to a shared file and `web-student-content`). Choice: (a). Reason: the frame and `web-student-content` stay unchanged. Undo: (b) in a later change; a follow-up issue is filed unless one exists.

- **F1 Four main-spec requirements say the picker's last entry is "Picture labels" (changed approved tests).** Question: `web-item-word-box` R4, `web-item-sort` R4, `web-item-image` R1 and `web-item-audio` R1 each have a scenario line that names "Picture labels" as the last entry (or as the entry after "Sorting into columns"), which is false once "Voice recording" is appended. Options: (a) MODIFY the four requirements, each copied whole from `main`, changing only that text; (b) reword the lines to point at web-content-items R2-S20. Choice: (a). Reason: the tests of those capabilities assert the last entry and change in this change (design "Existing tests this change edits"), so the spec line they prove must change with them; (a) is the same kind of change as D5 and D20. The changed text: "Voice recording" for the last entry (the Tab-order tail of R2-S20 as this change modifies it for sort and word-box). The tests `items/wordBox/registered.test.tsx`, `items/sort/registered.test.tsx`, `items/image/entry.test.tsx` and `items/audio/entry.test.tsx` change their expected last entry only (THEN follows the MODIFIED scenario, an approved test changed under the run decision). No open PR touches these four capabilities (#1013 touches `web-item-numeric` only). Undo: none short of dropping the entry.

### Routine

- **D2 Format order.** Q: which formats. Options: webm opus then mp4 (the issue) or a wider list. Choice: the issue's two, no `audio/webm`, no bitrate. Reason: the issue. Undo: add a type to `FORMATS`.
- **D3/D12 Value shape.** Q: how a send without an attached recording is stopped. Options: `{pending: true}` with a `check` (chosen); a frame change. Choice: value `null`, `{pending: true}` or `{mediaId}`; `check` gives `REQUIRED` or `NOT_ATTACHED`. Reason: the frame has no other hook, and a new take must clear a stale `mediaId`. Undo: remove `check`; Send then sends the old file.
- **F2 The attached state has no player of its own.** Q: after the 200 the frame keeps the View mounted, which cannot know the send happened, so a review player and "Press Send" would sit next to the frame's own player. Options: (a) a neutral note true before and after Send and "Record again", no player (the sent one is the frame's); (b) a "sent" signal from the frame. Choice: (a). Reason: one player at a time and no frame change. Undo: (b) in a frame change (the follow-up that also fixes D10).
- **F4 The value while a recording is asked for or runs.** Q: with a stored `{mediaId}` the value stayed the stored one while the student recorded, so Send sent the old file. Options: (a) the View remembers the answer it was mounted with, reports `{pending: true}` from the press of "Record", and hands the mounted answer back whenever it returns to ready with no take (Cancel, denied, no microphone, a thrown recorder) unless a confirmed "Record again" happened since mount (then it hands back `null`, F12); (b) accept it. Choice: (a). Reason: `NOT_ATTACHED` fits every pending sub-state and nothing is sent that the student did not pick. Undo: report `{pending: true}` only from the take on.
- **F6 Shown time and the real-recorder run.** Q: how the seconds are rounded and what a real recorder run asserts. Choice: elapsed is the floor of whole seconds, remaining is the limit minus that floor; a timer stop shows the limit, a manual Stop the floor; the real-`MediaRecorder` Chromium run asserts the state and the `m:ss` pattern only, the exact times run under the init-script fake with `page.clock`; the Chromium-flag `describe` is skipped on `phone-chrome` and `phone-safari` (WebKit has no fake-device flags). Reason: a real recorder with a real clock is flaky. Undo: none needed.
- **F12 A confirmed "Record again" clears the remembered mounted answer.** Q: after discard, Record, Cancel the View handed back the old stored answer, so Send sent the recording the student had replaced. Choice: the mounted answer is handed back only if no confirmed discard happened since mount, else `null`; test: discard, Record, Cancel, Send gives `REQUIRED` (R3-S12). Undo: keep the mounted answer for good.
- **F13 A separate NOT_ATTACHED text while asking and recording.** Q: "Press “Use this recording”…" names a button not on screen in those states. Choice: `answerErrors.NOT_ATTACHED_ACTIVE`, en "Finish the recording first.", ru «Сначала завершите запись.»; review and uploading keep the old text (R3-S12). Undo: one text for every pending sub-state.
- **D4/D6 Upload path.** Q: where the endpoint lives. Choice: a type-local constant `/api/student/media` and `uploadMedia` directly; `MediaUpload` is a file picker and is not reused. Undo: export the private constant of `MediaUpload` and import it.
- **D7 Two primaries.** Q: the recorder's action and "Send" are both primary. Options: (a) both; (b) the recorder's quiet. Choice: (a), as "one primary per group" (design-code), the Panel and the send row being separate groups. Undo: `variant="secondary"` on the recorder's buttons.
- **D8 No pulse.** Q: a pulsing recording dot. Choice: none (a pulse needs a new duration token and is blinking content over 5 s). Undo: add `--duration-pulse` and a reduced-motion rule.
- **D9 No icons on Record and Stop.** Choice: text only (design-code "Button roles"; no glyph exists). Undo: a new icon in a design change.
- **D11 After the confirmation** the recorder is ready; no auto-start. Reason: no recording starts while a dialog closes and an iPhone tap is kept. Undo: call "Record" after the confirmation.
- **D14 Cancel and errors.** Choices: "Cancel" in asking; `NotAllowedError` and `SecurityError` denied, everything else no microphone; a lost track keeps the take. Undo: one branch each in `useRecorder`.
- **D15 Input width** `--answer-width`. Undo: remove the wrapper's `max-inline-size`.
- **D16 No leave guard.** Undo: a `beforeunload` guard while a take exists (all answer types would need it).
- **D17 Failed stored player** is native only. Undo: an `error` listener and `ErrorWithRetry`.
- **D18 Two recorders** are independent. Undo: a shared "one at a time" context.
- **D19 `FRONTEND_CAPABILITIES`** and the placeholder key. Undo: not applicable (the check script needs it).
- **D20 The four modified `web-content-items` requirements** and R2's list moved to R2-S32 (500-character limit). Undo: not applicable.
- **Readings 1 to 7 of proposal.md** (outline text, `project` drops, `disabled` set, no-microphone state for a lost track with no data, no View player for a stored recording, own error texts, `m:ss`). Each is one line to change; reading 5 is the one the engineer may want to reverse.

## Decisions

1. **Files**, all new under `frontend/src/items/voice-recording/`: `entry.tsx`, `Editor.tsx`, `messages.ts` (check and 400 mapping), `limits.ts` (`MIN_LIMIT` 1, `MAX_LIMIT` 180, `MAX_TEXT` 20000, `DEFAULT_LIMIT` 60), `project.ts` (`project`, `outlineText`), `View.tsx` (the recorder shell and the review), `useRecorder.ts` (the state machine as a reducer plus the effects), `format.ts` (`pickFormat`, `clock(m:ss)`, words), `AnswerResult.tsx`, `check.ts`, `*.module.css`, tests, and `frontend/e2e/itemVoiceRecording.spec.ts` with `frontend/e2e/fakeRecorder.ts` (the init script). The entry is appended last in `ITEM_TYPES` (eighteenth, index 17); `mediaUrl` and the canonical-UUID test come from `items/image/project.ts` (shared, no behaviour change).
2. **The entry.** Code, names and icon from `catalogueRowOf('voice-recording')`; `initialPayload: () => ({prompt: i18n.t('items.placeholder.voice-recording'), timeLimitSeconds: 60})` (a new object each call; the UI language whatever `lang` is, as free-text); no `draftPayload`, no `draftFocus`; `answerBody: (value) => ({mediaId: value.mediaId})`; `check`; `AnswerResult`.
3. **The Editor** is the free-text twin: it holds the three field texts, emits `{prompt, text?, timeLimitSeconds}` on change and never on mount, re-derives the fields from the payload only when it no longer matches what they emit, registers one check that returns `payload.prompt` `REQUIRED`, `payload.timeLimitSeconds` `REQUIRED` (blank), `INVALID_FORMAT` (all ASCII digits `[0-9]`, never `\d` or a Unicode digit, outside 1 to 180, however long the string: the number may be imprecise or `Infinity` and is never sent) or `INVALID_TYPE` (anything else that is not blank: spaces, a sign, a point, an exponent, non-ASCII digits; never trimmed; R1-S9), and builds the messages once per set of errors from the snapshot of the Save press. The prompt's and text's lengths are the backend's alone. It never calls `onBusy`.
4. **The recorder state machine** is the table of "States per screen" below, a `useReducer` of `{state, take, error, announce}` driven by events (`press-record`, `granted`, `rejected`, `cancel`, `chunk`, `stopped`, `limit`, `track-ended`, `upload-*`, `confirm`, `unmount`). Effects: `getUserMedia({audio: true})` called synchronously inside the "Record" and "Try again" handlers (iOS needs the tap); `new MediaRecorder(stream, {mimeType})` with the first supported format (a constructor or `start()` that throws after a granted stream stops its tracks at once and gives the no-microphone state, R2-S5); `start()` with no timeslice; chunks collected on `dataavailable`; one `setTimeout(limit)` set on the recorder's `start` event, and the visible time computed from `Date.now()` minus the start time on a 250 ms interval (both driven by `page.clock`); the elapsed time shown is the floor of the seconds and the remaining time the limit minus that floor, the length of a limit stop is the limit and of a manual Stop the floor; `stop()` guarded by `recorder.state !== 'inactive'`; `Blob` built from the chunks on the `stop` event with the recorder's `mimeType` (a size 0 is "no data"); tracks stopped on stop, limit, cancel, discard, error and unmount (a stream that `getUserMedia` grants after the unmount or the cancel is stopped at once, no recording starts); blob URLs revoked on discard, replacement and unmount. `duration` is never read.
5. **Upload.** `uploadMedia('/api/student/media', file, {onProgress, signal})` with a `File` made from the blob (base type of the chosen format, `recording.webm` or `recording.mp4`). The abort rejection is not an error. `ApiError.status` and `.limitBytes` choose the message (413 with and without a limit, 409, 415, 404, no status = network, others generic); there is no client size constant. A success calls `onAnswer({mediaId: id})`. The unmount (including the remount by the frame's "Answer again") aborts a running upload, and a late success never calls `onAnswer`, so the frame's value cannot become a file chosen in a View that is gone (R2-S10).
6. **The value and the check.** The View keeps the answer it was mounted with and reports `onAnswer({pending: true})` once at the press of "Record" or "Try again" (asking, recording, review, uploading), `onAnswer({mediaId})` after an upload, `onAnswer(null)` after a confirmed "Record again", and `onAnswer(<the mounted answer>)` whenever it returns to ready, denied or no microphone with no local take (Cancel, a rejection, a thrown recorder; R3-S12), except that a confirmed "Record again" also clears the remembered mounted answer, so every later return reports `null`. `check(value)` returns `{0: ['REQUIRED']}` for a value with no `mediaId` and no pending marker (also `undefined`), `{0: ['NOT_ATTACHED']}` for `{pending: true}`, nothing otherwise. The View marks its main control (the state's primary button; the recorder's group with `tabindex="-1"` in the not-supported state) `aria-invalid="true"` with `aria-describedby` for the message under the recorder while `errors[0]` holds one of those codes and no recorder action followed; in the asking state that control is "Cancel" and in the recording state "Stop".
7. **`AnswerResult`** returns `null` unless the answer is an object whose `mediaId` is a canonical lowercase UUID; otherwise a `role="group"` named by the visible label "Sent recording" over `<audio controls preload="metadata" src={mediaUrl(id)} aria-label>`; it reads its props only.
8. **`project` and `outlineText`** as R1-S1 and R1-S2 say; both total over `null`.
9. **The View without `onAnswer`** (the preview, the lesson preview page) renders the prompt, the text, the limit line, a natively disabled "Record" and the note; it never touches `navigator.mediaDevices` or `MediaRecorder`.
10. **Tests (D1).** Vitest with `vi.stubGlobal` fakes of `MediaRecorder`, `navigator.mediaDevices`, `URL.createObjectURL` and `FakeXhr` (`ui/MediaUpload.test.tsx` has one) for every state and the value protocol; Playwright `frontend/e2e/itemVoiceRecording.spec.ts` with, in a describe of its own, `test.use({launchOptions: {args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']}, permissions: ['microphone']})` for the record, upload and send flow on `desktop-chromium` against the real backend; the phone projects (`phone-chrome`, `phone-safari`) and the states the flags cannot reach (not supported, asking, denied, no microphone, interruptions) use one init-script fake (`window.__fakeMic` with the modes `ok`, `denied`, `nodevice`, `pending`, `unsupported`) in every project; the fake delivers a real valid WebM or MP4 fixture, since the backend sniffs the bytes (the part header is ignored); `page.clock` for the 30 s and 10 s announcements, the limit and every exact time; the real-`MediaRecorder` run asserts the state and the `m:ss` pattern only, and its describe is skipped on `phone-chrome` and `phone-safari`. `phone-safari` cannot play a fake blob, so its tests read `src` and the controls. Real recording in Chrome, iPhone Safari and Firefox, the real permission prompt and a real denied permission are live-check items, never test claims. Per-file `launchOptions` is a worker option, so the spec file keeps the Chromium-flag tests in their own file section.

No new dependency. No Flyway migration. No new token, icon or `.agents/design/` edit.

## Existing tests this change edits

Rule: every full list of types gains "Voice recording" in its place (the fifth group "Recorded answers", last) and every count of registered types goes from seventeen to eighteen; the picker's "last entry" is now "Voice recording" (it was "Picture labels"; web-content-items R2-S9 and R2-S20 say so, and so do the MODIFIED `web-item-word-box` R4, `web-item-sort` R4, `web-item-image` R1 and `web-item-audio` R1, F1); picker indexes after the Order and match group are unchanged, the new entry is index 17; picker viewport heights are raised for the eighteenth entry and the fifth group label with a margin for Linux fonts (the implementer measures). Each is a changed existing test whose assertions and THEN stay, only the list, count, index, height or the expected last entry changes (a run decision; the last entry follows the MODIFIED scenarios of F1); no assertion is dropped and no THEN weakened. The set is the one the Audio change edited (`git diff` of `ui-item-audio` against `main`) plus the fixture swap of D5. The implementer confirms the list by grep (`ITEM_TYPES`, `toHaveLength(17)`, `Picture labels`, `'voice-recording'`) and by the full suite.

- Unit: `ui/ItemPicker.test.tsx` (web-content-items R2, R7, R12), `items/registry.test.tsx` (R7), `items/testOnlySetup.test.ts` (R13-S4: the other type is only `photo-answer`), `pages/ItemEditor.test.tsx` (R7-S1), `ruPages.test.tsx` (R2-S19), `items/{video,link,embed,labelPictures,image,audio}/entry.test.tsx` and `items/{reorder,sort,true-false,wordBox,free-text}/registered.test.tsx` (the registry length and lists; `items/image/entry.test.tsx` asserts `ITEM_TYPES` length 17 and the picker `all` length 17; `items/free-text/registered.test.tsx` lines 40-42 list the codes ending `audio`), `ui/ItemPicker.test.tsx` line 786 (`entryOf('voice-recording')` as a stub code, to be replaced by another unregistered code), and `ui/confirmationDialogs.test.tsx` and `pages/StudentLessonPage.test.tsx` (to be checked by grep), and possibly `pages/LessonPage.test.tsx` and the gap-fill tests (picker button index; not confirmed).
- Unit, the tests that assert the last entry of the four MODIFIED main-spec requirements of F1 (`web-item-word-box` R4-S1: `items/wordBox/registered.test.tsx`; `web-item-sort` R4-S1: `items/sort/registered.test.tsx`; `web-item-image` R1-S1: `items/image/entry.test.tsx`; `web-item-audio` R1-S1: `items/audio/entry.test.tsx`): the expected last entry changes from "Picture labels" to "Voice recording"; the assertion and its place stay, and the test titles keep their scenario IDs (an approved test changed under the run decision; Engineer must look, F1).
- Unit, the fixture swap of D5 (`voice-recording` becomes `photo-answer`, the expected catalogue name "Photo answer" / «Ответ фотографией»): `ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx`.
- E2E: `items.spec.ts` (count 17 to 18, the last entry, viewport heights), `itemWordBox.spec.ts`, `russianFit.spec.ts` (R2-S19: the fifth label and entry), `itemReorder.spec.ts` and `itemSort.spec.ts` (picker counts and positions), `studentSetup.ts` (if it counts or lists types), and the D5 swap in `studentResults.spec.ts`.
- The list may be incomplete: the implementer runs the suites and names any other edit under the same rule. `e2e/fixtures/typeCatalogue` and `items/catalogue.test.ts` build from the catalogue and are expected unchanged.

## UI design

### Screens touched

- The teacher's lesson page: the type picker (a new fifth group "Recorded answers" with "Voice recording"), the outline row, the editor pane (a new Editor) and "How students see it".
- The lesson preview page: the same View with a disabled "Record".
- The student's lesson page: the recorder inside the answer frame, and after a reload the frame's result block with the sent recording.
- The teacher's results page: the result under the item heading (the same `AnswerResult`; the page is not edited).

### Layout (desktop and 360 px)

- **Editor** (one column, `--space-block` apart, as `items/free-text/Editor.module.css`): Title, Task (text area, six rows), "Text to read aloud (optional)" (text area, six rows), "Time limit in seconds" (input `--answer-width` wide, hint under it), footer. The preview is sticky at the right from an editor of 50rem (`@container editor`), under the editor below it. One column at 360 CSS px.
- **Student item** (column `--reading-width`): item title (`LessonItem` heading), the prompt through `Content`, the "Read aloud" label (600) over the text in a `--color-surface-sunken` box when there is a text, then the recorder `Panel` (surface fill, divider edge, `--space-group` padding), then the frame's "Send" row and result block, separated by `--space-block`. At 360 the Panel is full width and its buttons are full width or wrap.

```
 Item title
 Prompt text through Content ...
 +- Read aloud ------------------------------+
 | The text to read (sunken box)             |
 +-------------------------------------------+
 +- Panel ------------------------------------+
 | You can record up to 1 minute.             |
 | [ Record ]                                 |
 +--------------------------------------------+
 [ Send ]
```

```
 Recording state                      Review state
 +--------------------------------+   +--------------------------------+
 | (mic) Recording                |   | Your recording                 |
 | 0:12            0:48 left      |   | Length 0:42                    |
 | [=====-------------------]     |   | [ audio  >  ----o---- ]        |
 | [ Stop ]                       |   | [ Use this recording ] [ Record again ]
 +--------------------------------+   | (error / status message here)  |
                                      +--------------------------------+
```

### States per screen

The recorder state machine (D7 to D18). Exactly one announcer per transition. `LiveStatus` is the always-rendered visually hidden `aria-live="polite"` region, the only announcer of the polite texts (rows 3, 6, 7, 8, 8a, 8b; the visible notes are plain text): it is set to the empty string and written in a later task (`setTimeout` 0), never in one React batch, so a repeated text is announced again (R2-S7 proves it with a `MutationObserver`). Every state has a scenario (R2 and R3 of `web-item-voice-recording`) and a shot (the shot list).

| # | State | Entry event | Visible text (en) | The one next action | Focus after the transition | Live-region text | Scenario |
|---|---|---|---|---|---|---|---|
| 1 | not supported | mount with no `MediaRecorder`, no `navigator.mediaDevices?.getUserMedia`, or neither format supported | neutral `StatusMessage` "This browser cannot record audio. Open the lesson in an up-to-date Chrome, Edge, Firefox or Safari." | none (the frame's "Send" stays; its check says "Record your answer…") | no move (page load) | none (static text) | R2-S1 |
| 2 | ready | mount (supported); "Cancel" in 3; a confirmed "Record again" | prompt, "Read aloud" box, "You can record up to 1 minute.", [Record] primary; with a stored answer also "You already sent a recording. A new one replaces it." | Record | Record after Cancel or confirm; none on mount | none | R2-S2 |
| 3 | asking permission | "Record" or "Try again" pressed, `getUserMedia` pending | "Waiting for the microphone. Allow it in the browser prompt." (plain text) and quiet [Cancel] | Cancel | Cancel | the text, written through `LiveStatus` | R2-S3 |
| 4 | permission denied | `NotAllowedError`, `SecurityError` | danger `ErrorWithRetry` "The microphone is blocked for this site. Open the site settings next to the address, set Microphone to Allow, then press “Try again”. On a phone, also check the browser's microphone permission in the system settings." | Try again | Try again | `role="alert"` (mounted with its text) | R2-S4 |
| 5 | no microphone | `NotFoundError`, `NotReadableError`, `OverconstrainedError`, `AbortError`, any other rejection; a granted stream whose `new MediaRecorder` or `start()` throws (the tracks stopped); a lost track or recorder error with no data | danger `ErrorWithRetry` "No microphone was found, or another app is using it. Connect a microphone or close the other app, then press “Try again”." | Try again | Try again | `role="alert"` | R2-S5, R2-S9 |
| 6 | recording | stream granted, `recorder.start()` (at once, no second press) | mic icon + "Recording"; "0:12"; "0:48 left"; `ProgressBar` of elapsed over limit; [Stop] primary | Stop | Stop | "Recording started. You can record up to 1 minute."; then "{{time}} left" at each remaining time that is a multiple of 30 s below the limit and "10 seconds left" at 10 s (limit above 10); never every second | R2-S6, R2-S7 |
| 7 | stopped by the limit | elapsed reaches the limit: `stop()` by the timer, data kept | the review (state 8) plus the neutral note "Time limit reached. Your recording is kept." (plain text) | Use this recording | the review line "Your recording" (`tabindex="-1"`) | the note, written through `LiveStatus` | R2-S8 |
| 8 | recorded (review) | "Stop" pressed; or a track that ended with data ("The microphone stopped working. The part you recorded is kept.") | "Your recording"; "Length 0:42" (from the timer); `<audio controls>` on the blob URL; [Use this recording] primary, [Record again] secondary | Use this recording | the review line | "Recording stopped. 0:42 recorded." | R3-S1 |
| 8a | uploading | "Use this recording" pressed, `uploadMedia` running | `ProgressBar` and percent, "Uploading the recording…", quiet [Cancel]; Use busy ("Uploading…"), Record again disabled | Cancel | Cancel | "Uploading the recording…" | R3-S2 |
| 8a' | upload canceled | "Cancel" in 8a | the review, no message | Use this recording | Use this recording | none | R3-S3 |
| 8b | attached | upload 201, `onAnswer({mediaId})` | the review line "Your recording", the neutral note "Recording attached to your answer." (true before and after "Send"), [Record again]; no player and no "Use this recording" | the frame's "Send" (outside the View) | the review line | the note, written through `LiveStatus` | R3-S4 |
| 8c | upload error | 413, 409, 415, network, 404, other | danger `StatusMessage` under the buttons, the review intact | the fix in the text (Record again, or Use this recording again) | Use this recording | `role="alert"` | R3-S5 |
| 9 | Record again confirmation | "Record again" pressed in 7, 8, 8b, 8c | native `Dialog` "Record again?" with the text and [Keep recording] (first, focused), danger [Discard and record again] | Keep recording | the dialog: Keep recording; closing returns to Record again; a discard goes to state 2 with focus on Record | the dialog's own semantics | R3-S7 |
| 10 | send with no attached recording | the frame's "Send" with a `null` or `{pending: true}` value, in any state from asking on | the message under the recorder ("Record your answer, then press “Use this recording”." for `null` in the ready state, "Press “Use this recording” to attach your recording, then send." for `{pending: true}` in review and uploading, "Finish the recording first." for `{pending: true}` in asking and recording), the current state's main control `aria-invalid` | the state's own action | the main control (the frame moves it): Cancel in asking, Stop in recording, Use this recording in review | none (the focus move and the `aria-describedby`) | R3-S6, R3-S12 |

Transitions: 2 to 3 (Record), 3 to 6 (granted), 3 to 4 or 5 (rejected, or a granted stream whose recorder throws), 3 to 2 (Cancel; a late stream is stopped), 4 or 5 to 3 (Try again), 6 to 8 (Stop), 6 to 7 (limit), 6 to 8 or 5 (a lost track with or without data), 8 to 8a, 8a to 8b or 8c or 8a' (Cancel), 8c and 8a' to 8a, 7, 8, 8b, 8c to 9 and 9 to 2 (confirm) or back (Keep). With `disabled` (the frame's `PUT` runs) "Record", "Try again", "Use this recording" and "Record again" are natively disabled and "Stop" and "Cancel" stay enabled (R2-S12). The microphone tracks stop on Stop, limit, Cancel, discard, error and unmount; a native `disabled` on the pressed button drops focus to `<body>` in some browsers, so each transition names its focus target and a test checks `document.activeElement` is never `<body>`.

Other screens: **Editor** default, errors (a field's own `FieldError`, the footer banner only for a path no field shows, focus on the topmost marked control), saving as every editor. **Preview**: the disabled "Record" and the note; empty: the muted `items.editor.preview.empty` line. **Result**: the frame's `ResultLine` "Waiting for the teacher" then the group "Sent recording" with the player; on the teacher's page the same under the item heading. **Loading**: the upload's progress (state 8a) is the only loading; the player of a stored recording uses `preload="metadata"`.

### Copy (i18n keys and text)

Keys under `items.voiceRecording`, every message ending with a full stop; `{{x, number}}` as in free-text; `␣` is U+00A0 in the Russian texts. The quoted button names come from `ui.tryAgain` («Повторить попытку») and `items.voiceRecording.use`.

| Key | en | ru |
|---|---|---|
| promptLabel | Task | Задание |
| textLabel | Text to read aloud (optional) | Текст для чтения вслух (необязательно) |
| limitLabel | Time limit in seconds | Лимит времени в секундах |
| limitHint | A whole number from {{min, number}} to {{max, number}} (up to 3 minutes). | Целое число от {{min, number}} до {{max, number}} (до 3␣минут). |
| errors.prompt.REQUIRED / TOO_LONG | Enter the task. / The task is longer than {{max, number}} characters. Shorten it. | Введите задание. / Задание длиннее {{max, number}}␣символов. Сократите его. |
| errors.text.TOO_LONG | The text to read aloud is longer than {{max, number}} characters. Shorten it. | Текст для чтения вслух длиннее {{max, number}}␣символов. Сократите его. |
| errors.timeLimitSeconds.REQUIRED | Enter the time limit. | Введите лимит времени. |
| errors.timeLimitSeconds.INVALID_FORMAT (also INVALID_TYPE) | Enter a whole number of seconds from {{min, number}} to {{max, number}}. | Введите целое число секунд от {{min, number}} до {{max, number}}. |
| `items.placeholder.voice-recording` | Describe what students should record. | Опишите, что ученикам нужно записать. |
| view.textLabel | Read aloud | Прочитайте вслух |
| view.limit | You can record up to {{time}}. | Можно записать до {{time}}. |
| view.previewNote | Students record their answer here. | Здесь ученики записывают ответ. |
| view.replaces | You already sent a recording. A new one replaces it. | Вы уже отправили запись. Новая запись заменит её. |
| duration.minutes / seconds (plural) | {{count}} minute(s) / {{count}} second(s) | {{count}}␣минута/минуты/минут; {{count}}␣секунда/секунды/секунд (one, few, many, other) |
| record / stop | Record / Stop | Записать / Остановить |
| unsupported | This browser cannot record audio. Open the lesson in an up-to-date Chrome, Edge, Firefox or Safari. | Этот браузер не умеет записывать звук. Откройте урок в актуальной версии Chrome, Edge, Firefox или Safari. |
| asking / cancel | Waiting for the microphone. Allow it in the browser prompt. / Cancel | Ожидание микрофона. Разрешите его в запросе браузера. / Отмена |
| denied | The microphone is blocked for this site. Open the site settings next to the address, set Microphone to Allow, then press “{{retry}}”. On a phone, also check the browser's microphone permission in the system settings. | Микрофон заблокирован для этого сайта. Откройте настройки сайта рядом с адресом, разрешите микрофон и нажмите «{{retry}}». На телефоне также проверьте разрешение микрофона для браузера в системных настройках. |
| noMic | No microphone was found, or another app is using it. Connect a microphone or close the other app, then press “{{retry}}”. | Микрофон не найден, или его использует другое приложение. Подключите микрофон или закройте другое приложение и нажмите «{{retry}}». |
| recording.label / left / progress | Recording / {{time}} left / Time used | Идёт запись / Осталось {{time}} / Использованное время |
| announce.started / stopped / left | Recording started. You can record up to {{time}}. / Recording stopped. {{time}} recorded. / {{time}} left | Запись началась. Можно записать до {{time}}. / Запись остановлена. Записано: {{time}}. / Осталось {{time}} |
| limitReached / interrupted | Time limit reached. Your recording is kept. / The microphone stopped working. The part you recorded is kept. | Лимит времени достигнут. Запись сохранена на странице. / Микрофон перестал работать. Записанная часть сохранена. |
| review.label / length | Your recording / Length {{time}} | Ваша запись / Длительность {{time}} |
| use / again | Use this recording / Record again | Использовать эту запись / Записать заново |
| uploading / attached | Uploading the recording… / Recording attached to your answer. | Загрузка записи… / Запись прикреплена к ответу. |
| again.title / body / keep / confirm | Record again? / This recording is removed from the page. A recording you already sent stays until you send a new one. / Keep recording / Discard and record again | Записать заново? / Эта запись будет удалена со страницы. Уже отправленная запись останется, пока вы не отправите новую. / Оставить запись / Удалить и записать заново |
| answerErrors.NOT_ATTACHED_ACTIVE (asking, recording) | Finish the recording first. | Сначала завершите запись. |
| answerErrors.REQUIRED / NOT_ATTACHED | Record your answer, then press “{{use}}”. / Press “{{use}}” to attach your recording, then send. | Запишите ответ и нажмите «{{use}}». / Нажмите «{{use}}», чтобы прикрепить запись, затем отправьте ответ. |
| errors.tooLarge (413) | The recording is larger than {{limit}}. Record again and keep it shorter. (no limit: The recording is too large. Record again and keep it shorter.) | Запись больше {{limit}}. Запишите заново и сделайте её короче. (без числа: Запись слишком большая. Запишите заново и сделайте её короче.) |
| errors.quota (409) | There is no space left for your answer files. Tell your teacher. | Для файлов ответов не осталось места. Сообщите учителю. |
| errors.format (415) | This browser's recording format is not accepted. Record again, or open the lesson in another browser. | Формат записи этого браузера не принимается. Запишите заново или откройте урок в другом браузере. |
| errors.network | The connection was lost. The recording was not uploaded. Press “{{use}}” to try again. | Соединение потеряно. Запись не загружена. Нажмите «{{use}}», чтобы повторить. |
| errors.generic | The recording could not be uploaded. Press “{{use}}” to try again. | Не удалось загрузить запись. Нажмите «{{use}}», чтобы повторить. |
| errors.notFound (404) | This lesson is closed or no longer available to you. Reload the page to see what changed. | Урок закрыт или больше вам недоступен. Обновите страницу, чтобы увидеть изменения. |
| result.sent | Sent recording | Отправленная запись |

Time in words goes through the plural keys ("1 minute 30 seconds"); the visible clock is `m:ss` with `tabular-nums`. The browser-specific words of `denied` are unverified (LC3). Reused with no change: `items.types.voiceRecording.*`, `items.groups.recorded`, `ui.tryAgain`, `studentLesson.result.unchecked`, `items.editor.preview.empty`, `fieldErrors.*`.

### A11y (focus order, keyboard, aria-*)

- **Editor Tab order:** Title, Task, "Text to read aloud (optional)", "Time limit in seconds", "Save", "Discard". Errors: `aria-invalid` and `aria-describedby`, no `role="alert"` in the Editor; focus on the topmost marked control.
- **Recorder:** every button is a native `<button type="button">` (the View sits in the frame's `<form>`); no key handlers; Enter and Space activate. One `LiveStatus` (always rendered, hidden, polite, set to the empty string and written in a later task) carries every polite announcement of the table, the notes of rows 3, 7 and 8b included (a status region mounted with its text is not announced by many screen readers); the visible timer is not live (a per-second live timer would be read every second). The danger texts are `role="alert"` (mounted with the text). The decorative microphone icon is `aria-hidden`.
- **Focus targets** are those of the table, never `<body>`; the review line "Your recording" has `tabindex="-1"`; after a request ends focus returns to the control that started it ("Use this recording" after an error). Native `disabled` on a pressed button: the focus is moved before or with the disable.
- **Review player:** native `<audio controls preload="metadata">` with `aria-label` "Your recording"; no `autoplay`, no `loop`; its keyboard use is the browser's.
- **Confirmation:** a native `<dialog>` as `RestartDialog`: Escape closes it, focus on "Keep recording" first and back on "Record again" after closing.
- **Send with no recording:** the current state's main control (Cancel, Stop or Use this recording) gets `aria-invalid="true"` and `aria-describedby` to the message under the recorder; the frame focuses it.
- WCAG: 2.2.1 (the teacher's limit is essential, and the limit is shown before "Record", "Stop" ends early and the take is kept), 2.2.2 (no moving content), 2.4.3, 2.4.11, 2.5.3 (visible names are the accessible names), 3.3.1 and 3.3.3, 4.1.3.

### Components and tokens

Reused: `TextArea`, `TextInput`, `FieldError`, `Content`, `Panel`, `Button`, `ButtonRow`, `ErrorWithRetry`, `StatusMessage`, `ProgressBar`, `Dialog` (as `RestartDialog`), `LiveStatus`, the frame's `ResultLine`, the `tVoiceRecording` icon. New: local CSS modules only. **No new token**; the CSS uses `--space-block`, `--space-group`, `--space-inline`, `--space-adjacent`, `--space-button-gap`, `--text-base`, `--text-small`, `--text-large`, `--text-reading`, `--weight-strong`, `--color-text`, `--color-text-muted`, `--color-surface`, `--color-surface-sunken`, `--color-divider`, `--radius`, `--answer-width`, `--content-width`, `--reading-width`, `--dialog-width`, `--control-height`, `--progress-height`, `--opacity-disabled`, `--focus-offset`. No pulse, so no duration token.

### Visual plan per screen and state

Hierarchy everywhere: primary is the state's one next action; secondary the state text, the timer and the player; tertiary the limit line, hints and notes.

- **Editor, default.** Primary: the Task area; secondary: the text area, the time limit; tertiary: hints. Order Title, Task, Text (optional), Time limit, footer; `--space-block` apart; the time-limit input `--answer-width` wide, the hint `--text-small` muted. One column at 360.
- **Editor, errors.** Each field's `FieldError` (alert icon, `--text-small`, `--color-danger-text`, strong border); the footer banner only for a path no field shows.
- **Preview box.** Sunken box in `--text-reading`: prompt, "Read aloud" label (600) over the text, "You can record up to 1 minute." muted `--text-base`, "Record" `disabled` (`--opacity-disabled`), the note muted `--text-base`; gaps `--space-group`. Empty prompt: the muted line.
- **Student, ready (2).** Item title, prompt, the "Read aloud" box (`--color-surface-sunken`, `--space-group` padding, `--radius`), then the Panel with the limit line (muted) and "Record" (primary; `fullWidth` on a phone). "Send" below, as every item.
- **Student, asking (3), denied (4), no microphone (5).** In the Panel: one line of text and "Cancel" (quiet), or the `ErrorWithRetry` (danger banner at full width, "Try again" below at its own width). The Panel's height changes with the state; content grows downward, nothing is reserved.
- **Student, recording (6).** Panel: a row of the mic icon and "Recording" (600), the timer `--text-large` 600 tabular, "0:48 left" muted, the `ProgressBar` (`--progress-height`) at full width, "Stop" primary. Status is text and icon, never colour alone, and nothing animates.
- **Student, review (7, 8, 8b).** Panel: "Your recording" (600), "Length 0:42" muted, `<audio controls>` at `inline-size: 100%`, a `ButtonRow` (`--space-button-gap`) with "Use this recording" (primary) and "Record again" (secondary); the limit note as a neutral `StatusMessage` above the buttons; once attached (8b) the player, the length and "Use this recording" are gone and the Panel holds "Your recording", the neutral note "Recording attached to your answer." and "Record again".
- **Student, uploading (8a) and errors (8c).** The same Panel: the bar, the percent and a quiet "Cancel" in `MediaUpload`'s row look; "Use this recording" busy, "Record again" disabled. Errors: a danger `StatusMessage` under the buttons so the buttons do not move.
- **Confirmation (9).** `Dialog` at `--dialog-width`; footer "Keep recording" (secondary, first, focused) and "Discard and record again" (danger); stacked when narrow.
- **Result.** The frame's `ResultLine` "Waiting for the teacher" (neutral, `clock`), then the group "Sent recording" (600) over the player capped at `--content-width`, full width at 360; no box around it. The teacher's page: the same under the item heading.

### Live-check items

For the PR "Live check" block (agents cannot do them; never proofs). They replace a Proofs entry for the real recordings (D1).

- **LC1.** `/student/courses/<c>/lessons/<l>`, student, `en`, Chrome desktop: the real microphone and the browser prompt, allow, record 10 s, Stop, play, "Use this recording", "Send", reload, play the sent recording. Reason: real audio and the prompt cannot be faked.
- **LC2.** The same, Safari on macOS and iPhone Safari, `en`: `audio/mp4`, the prompt per site, recording starting from the tap, playback, an upload under the 10 MB limit for a 3-minute take, the order of `isTypeSupported`. Reason: Safari's behaviour is inferred.
- **LC3.** A denied permission: block the microphone in the site settings, press "Record", read the text, change the setting, "Try again"; Chrome, Safari and Firefox. Reason: the `denied` wording is generic and unverified per browser.
- **LC4.** `/student/courses/<c>/lessons/<l>`, student, `en`, Chrome desktop: seek in the review player of a 1-minute take (the WebM header has no duration), and the "Length" line. Reason: an inferred header issue.
- **LC5.** Firefox: the real default format, `isTypeSupported('audio/webm;codecs=opus')`, a take, an upload; no 415 shown. Reason: the issue's inference, unverified.
- **LC6.** No microphone connected, and the microphone held by another app: the no-microphone state and its text. Reason: a real `NotFoundError` and `NotReadableError`.
- **LC7.** The student route of LC1, student, `en`, VoiceOver on Safari and NVDA: the announcements at the start, the asking text, 30 s, 10 s, stop, the limit note and the attached note (each written through `LiveStatus`), a repeated text announced again, focus never on `<body>`, the timer not read each second. Reason: screen reader output.
- **LC8.** The student route of LC1, student, 360 CSS px, `ru` and `en`, every state: buttons wrap or fill the width, no horizontal scroll, the Panel and the player fit. Reason: no phone shots.
- **LC9.** The student route of LC1, student, `en`, Chrome desktop: a take that reaches the limit in a real browser: the last chunk is kept and playable, the time shown equals the limit. Reason: timing with the real recorder.
- **LC10.** The student route of LC1, student, `en`, iPhone Safari and Android Chrome: locking the screen or switching tab during a recording: what the UI shows after the return. Reason: unknown behaviour outside the state table.
- **LC11.** The teacher's lesson page `/teacher/courses/<c>/lessons/<l>` (teacher, `ru`) to enter, then the student route of LC1 (student, `ru`) at 360 CSS px: a Voice recording item with 20000 Cyrillic characters in the prompt and the text: wrapping, scroll. Reason: content extremes.
- **LC12.** The teacher's results page `/teacher/courses/<c>/students/<s>/lessons/<l>`, teacher, `ru`: the player plays a student's recording (`Range`). Reason: real media read by the teacher.
- **LC13.** The student route of LC1, student, `en`, after the teacher edited the item (`itemChanged`): the student sees only the note about the sent recording and no player (reading 5). Reason: the engineer decides whether the View should play it.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `project-rules.md#Base rules`: "All colours, fonts, sizes, spacing, radii and shadows are tokens ... CSS has no raw colours and no raw px or rem lengths ... `.ts` and `.tsx` files have no inline styles; pages in `frontend/src/pages/` import no CSS and set no `className`." "Buttons never touch fields, cards or each other."
- `project-rules.md#Resolved conflicts`: C3 reuse a token first; C6 "Reduced motion removes non-essential motion but keeps state feedback"; C7 native elements, no key handlers on a `<button>`; C9/C18 touch floor 24 CSS px, controls `--control-height`; C10 "a message says what happened and how to fix it"; C11 ru quotes «»; C14 empty states are text plus an action; C16 "Icon sets are not added ... No emoji as icons."
- `design-code.md#Direction`: "One accent ... never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill ... one primary per group. Secondary: surface fill, control border. Quiet: transparent ... Danger: ... only for the destructive confirmation inside a dialog"; "Form buttons, primary buttons, dialog footer buttons ... keep their text"; "Do not append arrows to button text."
- `design-code.md#States`: Focus "`--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`"; Disabled "`--opacity-disabled`, `cursor: not-allowed` and the native `disabled`"; Loading "the button is disabled, its label becomes the progressive form, `aria-busy="true"`, and its width does not change"; pending retry keeps focus with `aria-disabled`; Error "an alert icon ... the message below it in danger text at `--text-small`"; Hover only under `@media (hover: hover)`.
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`. The icon is aligned to the first text line."
- `design-code.md#Components/Dialog`: "The safe choice comes first ... First focus ... goes to the safe choice when there are no fields"; its request error is a banner under the footer buttons.
- `design-code.md#Components/Fields`: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart"; "Optional fields get '(optional)' in the label".
- `design-code.md#Components/Builder`: the student preview is "How students see it", a `--color-surface-sunken` box in `--text-reading`; the footer has "Save", "Discard" and the status note.
- `design-code.md#Components/Lesson and homework (student)`: text column `--reading-width`; "audio is a native `<audio controls>`"; "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)".
- `design-code.md#Space and shape`: "A box is a surface fill plus a divider; a card is not wrapped around everything"; "Shadow only on overlays"; "Transitions: background-color, border-color, color and opacity only, `--duration-fast`."; "Parents lay children out with `gap`".
- `design-code.md#Type`: "Never below `--text-small`"; numbers in counters use `font-variant-numeric: tabular-nums`; headings `text-wrap: balance`, paragraphs `pretty`.
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never `<body>`; a view change focuses the new view's heading"; "After a form request ends ... focus returns to the control that had it when the request started"; "Icons that carry no information are `aria-hidden`".
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; ru: formal «вы», infinitive action buttons, imperative messages, ё always, "a non-breaking space (U+00A0) between a number and its unit", "text wraps and is never truncated".
- `checklist.md`: "Async updates ... need `aria-live="polite"`"; "Honor `prefers-reduced-motion` ... keep state feedback"; "Autoplay motion >5 seconds alongside other content needs pause, stop, or hide controls"; "Destructive actions need a confirmation in a native `<dialog>` ... or an undo window"; "Icon-only buttons need `aria-label`"; "Media controls need keyboard support".
- `accessibility.md#Live regions (4.1.3)` and `accessibility-patterns.md#Live regions and notifications`: "Use live regions to announce dynamic content changes ... without moving focus"; "Clear the container before writing to ensure the same message triggers a new announcement."
- `accessibility-wcag22.md`: 2.2.1 Timing Adjustable (the limit is the task's own, essential), 2.2.2 Pause, Stop, Hide, 2.4.3 Focus Order, 2.4.11 Focus Not Obscured, 2.5.3 Label in Name, 3.3.1 and 3.3.3 error identification and suggestion, 4.1.3 Status Messages.
- `refactoring-ui-patterns.md#Form design/Input sizing`: "short values (a code, a postcode, a number of minutes): narrower"; `#Interaction states`: "Loading: ... keep the layout size; announce the result through a `role="status"` message".
- `critique-rubric.md`: "Single focus", "One thing at a time" (one next action per state), the personas Sam (screen reader) and Casey (phone, interrupted): "Is state kept after leaving and coming back?" (the take is not kept; D16).

### Shot list

All 1280x800, `en`, into `frontend/screenshots/ui-item-voice-recording/`, taken by `.agents/zshots.md`; no "before" shots (a new type). Phone widths and `ru` are not shot (phone Playwright assertions and LC8). States reached by the init-script fake and `page.clock`.

Full screens (5):
1. `editor-default.png`: the teacher's lesson page, a new Voice recording item, the editor and the preview side by side (R1).
2. `student-ready.png`: the student lesson, state 2, the main screen of the type (R2).
3. `student-review.png`: state 8 with the player and both buttons (R3).
4. `student-sent.png`: after "Send": the result line "Waiting for the teacher" and the sent player (R4).
5. `teacher-results.png`: the results page with the recording under its item (R4).

Element crops (a state of the changed component each, with its reason; the full screens do not show it; shot 15 is the attached note with no player, and shot 4 the same View beside the frame's sent player):
6. `editor-errors.png`: prompt blank, limit 0, text too long: the three field errors.
7. `preview-box.png`: the disabled "Record" and the note; 8. `preview-empty.png`: the empty line.
9. `rec-unsupported.png` (no `MediaRecorder`), 10. `rec-asking.png` (a never-settling `getUserMedia`), 11. `rec-denied.png` (`NotAllowedError`), 12. `rec-nomic.png` (`NotFoundError`), 13. `rec-recording.png` (the faked clock at 0:12 of 1:00), 14. `rec-limit.png` (the clock past the limit), 15. `rec-attached.png`, 16. `rec-uploading.png` (a held request at 40 %), 17. `rec-error-413.png`, 18. `rec-error-409.png`, 19. `rec-error-network.png`, 20. `rec-send-no-take.png` (the frame's error, focus on the recorder), 21. `rec-confirm-dialog.png`.
22. `picker-open.png`: the picker with the fifth group "Recorded answers" and eighteen entries.
23. `rec-ready-stored.png`: state 2 with a stored recording (the note "You already sent a recording. A new one replaces it."); 24. `rec-interrupted.png`: the review with the note "The microphone stopped working. The part you recorded is kept." (shot 14 shows only the limit note). `student-ready.png` (shot 2) is the ready state with no stored answer.

Not shot, with the reason: the editor's saving state (as every editor); the lesson preview page (the same View as shot 7); `ru`, 360 px (LC8 and the phone assertions); real audio, the real prompt, a real permission block and Firefox or Safari behaviour (the live-check items).

## Risks / Trade-offs

- **Fakes are not the browsers.** The init-script fake and the Chromium flags prove our code's states, not the real `MediaRecorder` in Safari or Firefox; the format order and Safari's MP4 are inferred (D1; LC2, LC5).
- **WebM duration.** Chrome's `MediaRecorder` WebM has no duration in its header, so the review player may show an unknown length and a poor seek bar; the "Length" line comes from the timer (LC4).
- **A take is lost on reload or navigation** (D16); a student who recorded 3 minutes and reloads re-records.
- **iPhone.** `getUserMedia` must run inside the tap handler; after the confirmation the recorder goes to ready so that "Record" is a fresh tap (D11). Unverified; LC2.
- **Two recorders on one page** can record at once (D18).
- **A stale `mediaId`** shows the generic banner (D13).
- **The "itemChanged" case** shows no player for the stored recording (reading 5, LC13).
- **PR conflicts.** The picker lists, counts and i18n keys are shared; the merge rule of tasks.md covers it.
