# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. Targeted Playwright runs use `desktop-chromium` with `--grep-invert zshots` while the temporary zshots spec exists. Read design.md before the first group (twins: `items/free-text/` for the Editor with a check, the controlled View, `AnswerResult` and the registry tests; `items/audio/` for the catalogue parts and the player; `ui/MediaUpload.test.tsx` for the `FakeXhr`; `ui/RestartDialog.tsx` for the confirmation; `e2e/itemFreeTextAnswer.spec.ts` and `e2e/studentSetup.ts` for the student fixtures). Each slice aims at an agent context under about 150k.

## Run rules

- **Merge rule.** After the last slice and before the test-runner's full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). A mechanical conflict in that merge (a shared list, i18n keys, a registry entry) is resolved by keeping both sides; a real clash of behaviour is not guessed: return it with the files named. After the reviews start, `main` is merged again only when the engineer asks.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run (`npm --prefix frontend run test`) goes through `lockf -k /tmp/teachdash-unit.lock`. The test-runner's full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Targeted Playwright runs take no lock and use `--workers=2`.
- **Fakes and fixtures.** Vitest uses `vi.stubGlobal` fakes of `MediaRecorder`, `navigator.mediaDevices` and `URL.createObjectURL`, and the `FakeXhr` of `ui/MediaUpload.test.tsx`. The Chromium fake-device flags (`--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`, with `permissions: ['microphone']`) are a per-file `test.use` in the spec file section that runs the record, upload and send flow on `desktop-chromium`; the phone projects and every state the flags cannot reach use one init-script fake of `MediaRecorder` and `getUserMedia` (`window.__fakeMic`: `ok`, `denied`, `nodevice`, `pending`, `unsupported`) that delivers a real valid WebM or MP4 fixture, since the backend sniffs the bytes; `page.clock` drives the 30 s and 10 s announcements and the limit. Real recording in Chrome, iPhone Safari and Firefox, the real prompt and a real denied permission are live-check items (design.md LC1 to LC13), never test claims.
- `ui/AnswerFrame.tsx`, `api/studentLessons.ts`, `ui/MediaUpload.tsx` and `web-media` are not edited by this change.

## 1. Registry entry, `project`, check, strings and the lists (R1-S1, R1-S2, R3-S11, web-content-items R2, R7, R12, R13)

- [x] 1.1 Add `web-item-voice-recording` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`.
- [x] 1.2 The copy keys of design.md "Copy" in `en.json` and `ru.json` (`items.voiceRecording.*`, `items.placeholder.voice-recording`, the Russian plural forms of the time words). Test: web-item-voice-recording/R3-S11.
- [x] 1.3 `items/voice-recording/limits.ts`, `project.ts` (`project`, `outlineText`), `check.ts` (the value protocol: `REQUIRED`, `NOT_ATTACHED`), and a minimal `entry.tsx` (names and icon from the catalogue, `initialPayload`, `answerBody`, `check`, a placeholder Editor, View and `AnswerResult` completed in groups 2 to 5); append the entry to `ITEM_TYPES` (eighteenth). Tests: web-item-voice-recording/R1-S1, R1-S2; web-content-items/R2-S32 (the pick) and R7-S19 once the Editor lands in group 2.
- [x] 1.4 Edit the existing unit and e2e tests of design.md "Existing tests this change edits" (web-content-items R2-S2, R2-S4, R2-S9, R2-S19, R2-S20, R2-S21, R7-S1, R12-S6, R12-S9, R13-S4; and the last entry asserted for the MODIFIED web-item-word-box R4-S1 in `items/wordBox/registered.test.tsx`, web-item-sort R4-S1 in `items/sort/registered.test.tsx`, web-item-image R1-S1 in `items/image/entry.test.tsx` and web-item-audio R1-S1 in `items/audio/entry.test.tsx`: "Picture labels" becomes "Voice recording", the test titles keep their scenario IDs; also `items/free-text/registered.test.tsx` lines 40-42, `ui/ItemPicker.test.tsx` line 786, and the check by grep of `ui/confirmationDialogs.test.tsx` and `pages/StudentLessonPage.test.tsx`) under its rule; name any further edit in the PR. Confirm the list by `grep` and by the full suite; the D5 fixture swap is group 5 (not needed in group 1: its tests still pass with the placeholder `AnswerResult`).
- [x] 1.5 Run lint, format check, `VITEST_MAX_WORKERS=4` unit tests of the touched files, build, `scripts/check-scenario-coverage.sh` and targeted Playwright (`items`, `russianFit`, `itemWordBox`, `itemSort`, `itemReorder`, `typeCatalogueFit`, `itemLabelPictures`, `itemEmbed`, `itemImage`, `itemAudio`) with `--workers=2`.

## 2. The Editor and the preview (R1-S3 to R1-S8, web-content-items R2-S32, R7-S19)

- [x] 2.1 `Editor.tsx`, `messages.ts`, `Editor.module.css`: the three fields, the payload emitted, the registered check, the messages of the check and of a 400, the width wrapper (`--answer-width`). Tests: web-item-voice-recording/R1-S3 (Vitest; the computed width is a Playwright assertion of 2.3), R1-S4, R1-S5, R1-S6, R1-S9 (the list of inputs, the parser rule `[0-9]`); web-content-items/R7-S19.
- [x] 2.2 `View.tsx` in its preview form (no `onAnswer`): prompt, text, limit line, disabled "Record", note, the empty line; the lesson preview page. Tests: web-item-voice-recording/R1-S7 (the colour and size values are Playwright assertions); web-content-items/R2-S32.
- [x] 2.3 `frontend/e2e/itemVoiceRecording.spec.ts` (editor part), against the real backend on the three projects: web-item-voice-recording/R1-S8, the computed width of R1-S3, and the 360 px and `ru` fit of R1-S3.
- [x] 2.4 Run lint, format check, unit tests (`VITEST_MAX_WORKERS=4`), build, `scripts/check-scenario-coverage.sh` and `itemVoiceRecording` on `desktop-chromium` with `--workers=2`.

## 3. The recorder: states, timer, announcements (R2)

- [x] 3.1 `format.ts` (`pickFormat`, `clock`, the time words), `useRecorder.ts` (the reducer and the effects of design.md decision 4), the View's states 1 to 7 and the announcements, `View.module.css`; `e2e/fakeRecorder.ts` (the init script, with the valid WebM and MP4 bodies). Tests (Vitest): web-item-voice-recording/R2-S1 to R2-S6, R2-S8 to R2-S10 (R2-S10 includes the unmount during an upload, with no `onAnswer` after it, and a `getUserMedia` that settles after the unmount), R2-S12, R2-S13 (component half); R2-S5 includes a recorder that throws after a granted stream; the timer and the announcements of R2-S7 are Playwright tests with `page.clock` (the `MutationObserver` log of the `LiveStatus` region proves the clear).
- [x] 3.2 Playwright, the init-script fake on the three projects: R2-S1 to R2-S5 states, R2-S6 (exact times under `page.clock`), R2-S7, R2-S8, R2-S11, R2-S13, R2-S14 (360 px and `ru` fit, the keyboard path, `document.activeElement` never `<body>`). Playwright on `desktop-chromium` with the Chromium fake-device flags in their own spec file `e2e/itemVoiceRecordingDevice.spec.ts` (`launchOptions` cannot be set in a `describe`), skipped on `phone-chrome` and `phone-safari`: R2-S6 with the real `MediaRecorder` (asserts the state and the `m:ss` pattern only; the exact "0:12" and "0:48 left" run under the init-script fake with `page.clock`).
- [x] 3.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `itemVoiceRecording` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once.

## 4. Review, upload, errors, the check and the confirmation (R3)

- [x] 4.1 The review (player, length, buttons), the upload with `uploadMedia`, the attached state, the errors under the recorder, the confirmation `Dialog`, the value protocol of design.md decision 6 (with the Vitest case discard, Record, Cancel, Send gives REQUIRED, R3-S12) and the aria-invalid mark of the main control; `AnswerResult` stays the placeholder until group 5. Tests (Vitest with `FakeXhr` and the stubs): web-item-voice-recording/R3-S1 to R3-S3, R3-S5, R3-S6, R3-S7, R3-S9, R3-S12 (component half over `LessonItemView`).
- [x] 4.2 Playwright: the Chromium fake-device flow against the real backend (R3-S4, R3-S8, the real element of R3-S1), the held and failed uploads by `page.route` on the three projects (R3-S2, R3-S3, R3-S5 for 413, 409 and 415, R3-S9), the focus of R3-S6 and R3-S7, and R3-S10 (360 px, `ru`, keyboard).
- [x] 4.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `itemVoiceRecording` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once.
- [x] 4.4 Working shots (not the final ones): capture the five full screens of design.md "Shot list" that exist by now (editor, student ready, student review) and the crops of states 1 to 9 by `.agents/zshots.md`, so the main UI can be looked at before the last slice; fix what the look shows.

## 5. The result view and the existing `voice-recording` fixtures (R4, D5)

- [x] 5.1 `AnswerResult.tsx` and its mount in the entry; exported from the module. Tests: web-item-voice-recording/R4-S1, R4-S4 (Vitest over the frame).
- [x] 5.2 Edit the existing tests that use `voice-recording` as the unregistered code (`ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx`, `e2e/studentResults.spec.ts`; confirm by `grep -rn "voice-recording" frontend/src frontend/e2e`) to `photo-answer` and the catalogue name "Photo answer" / «Ответ фотографией»: only the fixture code and the expected name change, no assertion is dropped, no THEN changes. Tests: web-course-students/R6-S2, R6-S4.
- [x] 5.3 Playwright: web-item-voice-recording/R4-S2 (the Chromium fake device and the real backend: send, reload, the stored note, the player, a new send), R4-S3 (the teacher's results page against the real backend), R4-S5 (360 px, `ru`, three projects).
- [x] 5.4 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh --strict` and `itemVoiceRecording` and `studentResults` on `desktop-chromium`.

## 6. After the last slice

- [x] 6.1 Apply the merge rule of "Run rules": fetch and, if `origin/main` moved, merge it with a plain merge commit; if a MODIFIED requirement of this change (web-content-items R2, R7, R12, R13; web-course-students R6) changed on `main` meanwhile, return it with the requirement named (the spec writer copies it again).
- [x] 6.2 The `test-runner` role runs the full suite on all 3 projects (`desktop-chromium`, `phone-chrome`, `phone-safari`) under the lock of "Run rules"; fix what fails. A fresh `reviewer` checks the diff of the existing tests against their scenarios.
- [x] 6.3 Capture the final shots of design.md "Shot list" (1280x800) by `.agents/zshots.md`, every state of the table once.
- [x] 6.4 Write the live-check content of design.md "Live-check items" (LC1 to LC13) for the PR block, and open the follow-up issue for D13 (a precise message for a 400 at `mediaId`) unless an existing issue covers it. (The live-check content is in the PR "Live check" block; D13 is covered by the open issue #701, commented at the clarify phase, so no new issue.)

## 7. Code-gate round 1 fixes

- [x] 7.1 The spec fix: R2-S2, R3-S6, R3-S7 of the delta, design.md (D10, decision 6, table rows 9 and 10, A11y, Layout, Copy with `uploadingButton` and the genitive duration keys, Components and tokens, Shot list, Decisions to check), proposal.md "Code phase decisions".
- [ ] 7.2 The code and test fixes of code-gate F1 to F5 and visual F1 to F5 (tests: web-item-voice-recording/R2-S2 (the width assertion and the ru limit lines), R2-S6, R3-S4, R3-S6, R3-S7 (the uploading run is dropped), R3-S12).
- [ ] 7.3 Retake the touched shots and the new crop `rec-send-active.png`.
- [ ] 7.4 The targeted Playwright run on the three projects and the full Vitest run.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`.
- Archive the change in the same PR (ADDED `web-item-voice-recording` R1 to R4; MODIFIED `web-content-items` R2, R7, R12, R13 and `web-course-students` R6) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
