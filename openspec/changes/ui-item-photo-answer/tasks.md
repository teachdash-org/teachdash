# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. Targeted Playwright runs use `desktop-chromium` with `--grep-invert zshots` while the temporary zshots spec exists. Read design.md before the first group (twins: `items/voice-recording/` for the entry, the Editor with a check, the value protocol, `LiveStatus` and `AnswerResult`; `ui/MediaUpload.tsx` and `ui/MediaUpload.test.tsx` for the picture upload and the `FakeXhr`; `items/image/` for the thumbnail and `mediaUrl`; `e2e/voiceRecordingSetup.ts` and `e2e/studentSetup.ts` for the student fixtures; `e2e/pictureFiles.ts` and `e2e/mediaUpload.spec.ts` for the files). Each slice aims at an agent context under about 150k.

## Run rules

- **Merge rule.** After the last slice and before the test-runner's full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). A mechanical conflict in that merge (a shared list, i18n keys, a registry entry) is resolved by keeping both sides; a real clash of behaviour is not guessed: return it with the files named. After the reviews start, `main` is merged again only when the engineer asks.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run (`npm --prefix frontend run test`) goes through `lockf -k /tmp/teachdash-unit.lock`. The test-runner's full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Targeted Playwright runs take no lock and use `--workers=2`.
- **Files and fixtures.** Vitest uses the `FakeXhr` of `ui/MediaUpload.test.tsx`, a `prepareImage` stub (`vi.mock('../../media/prepareImage')` or the `prepareImageWith` engine stub) and `URL.createObjectURL` stubs. Playwright feeds fixture files to the file inputs with `setInputFiles` (PNG from `e2e/pictureFiles.ts`, a new JPEG and WebP buffer helper next to it, an undecodable file as in `e2e/mediaUpload.spec.ts:701`), holds and fails requests with `page.route`, `e2e/hold.ts` and `e2e/fixtures/fakeXhr.ts`, and never uses a real camera or the device picker. The camera, an iPhone HEIC, the permission prompt and a phone's memory are live-check items (design.md LC1 to LC13), never test claims. The stack may be run with `docker compose up --build --wait` (compose project `teachdash-claude`, default ports); no `.env` file and no `infra/dev.env` is read.
- `ui/AnswerFrame.tsx`, `ui/MediaUpload.tsx` and `web-media` are not edited by this change; `api/studentLessons.ts` is edited only in `answerProblem` (D1).

## 1. The registry entry, the strings, `project`, `check` and the `mediaIds[i]` mapping (R1-S1, R1-S2, R3-S12, web-student-content R4-S20)

- [x] 1.1 Add `web-item-photo-answer` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh` (D23).
- [x] 1.2 The copy keys of design.md "Copy" in `en.json` and `ru.json` (`items.photoAnswer.*`, `items.placeholder.photo-answer`, the Russian plural forms). Test: web-item-photo-answer/R3-S12.
- [x] 1.3 `items/photo-answer/limits.ts`, `project.ts` (`project`, `outlineText`), `check.ts` (the value protocol: `REQUIRED`, `NOT_ATTACHED`, `TOO_MANY`), and a minimal `entry.tsx` (names and icon from the catalogue, `initialPayload`, `answerBody`, `check`, placeholder Editor, View and `AnswerResult` completed in groups 3 to 6); append the entry to `ITEM_TYPES` (nineteenth). Tests: web-item-photo-answer/R1-S1, R1-S2; the pick of web-content-items/R2-S33 and R7-S20 once the Editor lands in group 3.
- [x] 1.4 `api/studentLessons.ts` `answerProblem` reads `mediaIds[i]` like `answer[i]` (D1). Tests: web-student-content/R4-S20 (a unit test of `answerProblem` in `api/studentLessons.test.ts` and the frame test over a stub entry in `ui/LessonItemView.test.tsx` or where R4-S10 and R4-S17 are proven); the existing cases stay.
- [x] 1.5 Run lint, format check, `VITEST_MAX_WORKERS=4` unit tests of the touched files, build and `scripts/check-scenario-coverage.sh`.

## 2. The existing tests that count, list or use the types (web-content-items R2, R7, R12, R13; web-course-students R6; the D7 requirements)

Groups 1 and 2 are one implementer run in a row: the lists and counts of the existing tests break at 1.3 (the entry is appended) and are fixed in 2.1.

- [x] 2.1 Edit the existing unit and e2e tests of design.md "Existing tests this change edits" under its rule (counts 18 to 19, `all[17]` to `all[18]`, the code lists, the last entry of the MODIFIED requirements of D7, viewport heights for the nineteenth entry, the fixture codes of D5 and D6); the test titles keep their scenario IDs; name any further edit in the PR; confirm the list by grep and by the full suite. Tests: web-content-items/R2-S2, R2-S4, R2-S9, R2-S19, R2-S20, R2-S21, R2-S32, R7-S1, R12-S6, R12-S8, R12-S9, R13-S4; web-course-students/R6-S2, R6-S4; the last entry of web-item-word-box/R4-S1, web-item-sort/R4-S1, web-item-image/R1-S1, web-item-audio/R1-S1 and web-item-voice-recording/R1-S1.
- [x] 2.2 The fixture swaps: `ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx` and `e2e/studentResults.spec.ts` use `video` (heading "Video" / «Видео») where they used `photo-answer`; `ui/AnswerResultItem.test.tsx` also gains the R6-S4 case with a stub registry that has no `photo-answer` entry and an untitled `photo-answer` item (heading "Photo answer" / «Ответ фотографией», then the result line only); `pages/ItemEditor.test.tsx` R12-S8 uses a test registry with no `photo-answer` entry; `e2e/items.spec.ts` R3-S31 uses a code that is in neither the catalogue nor the registry. No assertion is dropped and no THEN weakened.
- [x] 2.3 Run lint, format check, the full Vitest run through the lock, build, `scripts/check-scenario-coverage.sh` and targeted Playwright (`items`, `russianFit`, `itemWordBox`, `itemSort`, `itemReorder`, `typeCatalogueFit`, `itemLabelPictures`, `itemEmbed`, `itemImage`, `itemAudio`, `itemVoiceRecording`, `studentResults`) on `desktop-chromium` with `--workers=2`.

## 3. The Editor and the preview (R1-S3 to R1-S8, web-content-items R2-S33, R7-S20)

- [x] 3.1 `Editor.tsx`, `messages.ts`, `Editor.module.css`: the task area and the select, the payload emitted, the registered check, the messages of the check and of a 400, the width (`--answer-width`). Tests: web-item-photo-answer/R1-S3 (Vitest; the computed width is a Playwright assertion of 3.3), R1-S4, R1-S5, R1-S6; web-content-items/R7-S20.
- [x] 3.2 `View.tsx` in its preview form (no `onAnswer`): prompt and disabled "Take or choose a photo", the empty line; the lesson preview page. Tests: web-item-photo-answer/R1-S7 (the colour and size values are Playwright assertions); web-content-items/R2-S33.
- [x] 3.3 `frontend/e2e/itemPhotoAnswer.spec.ts` (editor part) and `frontend/e2e/photoAnswerSetup.ts`, against the real backend on the three projects: web-item-photo-answer/R1-S8, the computed width of R1-S3, and its 360 px and `ru` fit.
- [x] 3.4 Run lint, format check, unit tests (`VITEST_MAX_WORKERS=4`), build, `scripts/check-scenario-coverage.sh` and `itemPhotoAnswer` on `desktop-chromium` with `--workers=2`.

## 4. The photo list: pickers, tiles, remove, limits, the stored answer (R2)

- [x] 4.1 `Thumb.tsx`, `PhotoTile.tsx`, `usePhotoList.ts` (the reducer and the preparation queue), `View.tsx` (the pickers, the counter, the grid, the notes, the focus table), `View.module.css`: the states P1 to P6 and the list states L1 to L9 of design.md, with the upload and the errors stubbed to the extent group 5 needs. Tests (Vitest): web-item-photo-answer/R2-S1 to R2-S11, R2-S13 and R2-S14 (R2-S8 with the deferred `prepareImage`, R2-S10 with the unmount).
- [x] 4.2 Playwright on the three projects: R2-S2, R2-S3 and R2-S4 against the real backend with `setInputFiles`, the two items of R2-S14, R2-S11 (the keyboard path and `document.activeElement` never `<body>`), R2-S12 (360 px, 320 px and `ru` fit: two tiles per row, no horizontal scroll, the Tab order) with held uploads.
- [x] 4.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `itemPhotoAnswer` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once (the `min()` in the grid formula is checked on `phone-safari`).

## 5. Upload, errors, the check and the value (R3)

- [x] 5.1 The upload with `prepareImage` and `uploadMedia`, the abort on cancel and unmount, the error kinds of design.md decision 4, "Try again", the value protocol and the marks of decision 5, the `rejected` tile for `errors[i]` (each `errors` object applied once, the closed list of codes, a held object after a removal marks nothing: the View's unit test of R3-S9), the FAILED and FAILED_FINAL texts, the `LiveStatus` announcements and the extra-files `StatusMessage`. Tests (Vitest with `FakeXhr` and the stubs): web-item-photo-answer/R3-S1 to R3-S6, R3-S9 and R3-S10 (the `MutationObserver` log proves the clear), and the component halves of R3-S7 and R3-S8.
- [x] 5.2 Playwright: the real-backend flow (R3-S1, where the stored file read back by `GET /api/media/{id}` has no Exif segment; R3-S7; R3-S8), the held and failed uploads by `page.route` on the three projects (R3-S3 to R3-S5), the stubbed 400 at `mediaIds[i]` (R3-S9), the focus of R3-S5 and R3-S6 with the keyboard, R3-S11 (360 px, `ru`, keyboard).
- [x] 5.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `itemPhotoAnswer` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once.
- [ ] 5.4 Working shots (not the final ones): capture the full screens of design.md "Shot list" that exist by now (editor, student empty, student full) and the crops of the tile states and of the held `PUT` (`send-held.png`) by `.agents/zshots.md`, so the main UI can be looked at before the last slice; fix what the look shows.

## 6. The result view and its viewer (R4)

- [ ] 6.1 `PhotoViewer.tsx`, `AnswerResult.tsx` and its mount in the entry; both exported from the module. Tests: web-item-photo-answer/R4-S1, R4-S2, R4-S5 (Vitest over the frame).
- [ ] 6.2 Playwright: web-item-photo-answer/R4-S3 (send, reload, the sent photos, the popup, a new send), R4-S4 (the teacher's results page against the real backend, `ru`), R4-S6 (360 px, `ru`, three projects).
- [ ] 6.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh --strict` and `itemPhotoAnswer` and `studentResults` on `desktop-chromium`.

## 7. After the last slice

- [ ] 7.1 Apply the merge rule of "Run rules": after the last slice and before the test-runner's full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it with a plain merge commit (never a rebase, never a force-push); a mechanical conflict (a shared list, i18n keys, a registry entry) is resolved by keeping both sides; a real clash of behaviour is not guessed: return it with the files named. After the reviews start, `main` is merged again only when the engineer asks. If a MODIFIED requirement of this change (web-content-items R2, R7, R12, R13; web-course-students R6; web-student-content R4; the D7 requirements) changed on `main` meanwhile, return it with the requirement named (the spec writer copies it again).
- [ ] 7.2 The `test-runner` role runs the full suite on all 3 projects (`desktop-chromium`, `phone-chrome`, `phone-safari`) under the lock of "Run rules"; fix what fails. A fresh `reviewer` checks the diff of the existing tests against their scenarios (D5, D6, D7).
- [ ] 7.3 Capture the final shots of design.md "Shot list" (1280x800) by `.agents/zshots.md`, every state of the tables once (including L5, `send-held.png`), "Send" by keyboard where the shot shows a focus ring.
- [ ] 7.4 Write the live-check content of design.md "Live-check items" (LC1 to LC13) for the PR block; the follow-up for the Safari WebP point is #1044, already filed.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`.
- Archive the change in the same PR (ADDED `web-item-photo-answer` R1 to R4; MODIFIED `web-content-items` R2, R7, R12, R13, `web-student-content` R4, `web-course-students` R6, `web-item-voice-recording` R1, `web-item-audio` R1, `web-item-image` R1, `web-item-sort` R4, `web-item-word-box` R4) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
