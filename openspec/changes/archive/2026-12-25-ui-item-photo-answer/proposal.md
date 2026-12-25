# Photo answer item: editor, student photo upload and result view

## Clarifications

Unattended run (orchestrator mode). The issue's Scope, Contract and Decisions (#480) are the engineer's own and win over any point below. No question was put to the engineer; every point below was decided without an answer, as marked. The sources are `.agents/reports/ui-item-photo-answer/clarify.md` (D1 to D23) and `frontend-researcher-1.md`; where the researcher's recommendation differs from D14 or D18, the decision wins. The model change is the archived `ui-item-voice-recording` (#479); its review findings (the spec critic rounds 1 to 4, the code gate and the visual review) are applied here before they can recur.

### The engineer's written decisions (issue #480, "Scope", "Contract", "Decisions")

- The teacher adds a Photo answer item and edits a prompt (Markdown, required, up to 20000) and the number of photos (a whole number 1 to 5, default 1); a 400 puts each message at `payload.prompt|maxPhotos`; the preview shows the prompt and a disabled "Take or choose a photo".
- The student picks photos with two buttons, "Take a photo" (`accept="image/*"`, `capture="environment"`) and "Choose from device" (`multiple`, only as many as the free slots); a counter "n of <maxPhotos>"; each chosen photo shows a thumbnail with a "Remove photo" button (its accessible name includes its position); nothing beyond the limit is added; a file that cannot be decoded as JPEG, PNG or WebP gets the unsupported-type message.
- Before upload each photo is resized and its Exif removed with `prepareImage` of #476 (this type has its own pickers, not the #476 control); each photo is uploaded with `uploadMedia` to `POST /api/student/media` as soon as it is chosen (one progress line per photo, cancel, "Try again" per failed photo); when every chosen photo has uploaded the View calls `onAnswer({mediaIds: [...]})` in the shown order, and the PUT is the send button of the answer frame of #135 (the #119 contract is unchanged); photos that already uploaded are kept when another one fails.
- After a send the student sees the sent photos (`GET /api/media/{id}`) and "Waiting for the teacher" (icon `clock`, result `unchecked`); a re-send replaces the whole set: photos kept in the list stay linked, removed ones are deleted by the backend and free their quota.
- Errors under the control: 413 `FILE_TOO_LARGE`, 409 `MEDIA_QUOTA_EXCEEDED`, 415, 400 at `mediaIds[i]` `INVALID_FORMAT`, network; at 360 px the thumbnails are two per row.
- Result view (the registry's `AnswerResult`, #119): the stored photos as thumbnails that open full size, shown by the student's lesson after a reload (#135) and by the teacher's results page (#138); `AnswerResult` and its viewer are exported and usable outside the lesson page (#481, #495).
- Contract: payload `{prompt, maxPhotos}`, student projection exactly that; answer `{mediaIds}`; the result is always `unchecked`; the student path has no client size constant (the server's `FILE_TOO_LARGE` with `limitBytes` and `MEDIA_QUOTA_EXCEEDED` are authoritative); a new item is created at once on a pick with `initialPayload(lang)` = `{prompt: <items.placeholder.photo-answer>, maxPhotos: 1}`; every control works by keyboard; no horizontal scroll at 360 CSS px; strings in `en` and `ru`; image resize longest side 2048 px, quality 0.85, Exif removed.
- Size: 4 requirements: R1 editor and preview, R2 choosing and removing photos, R3 uploading, errors and the sent state, R4 result view (student reload and teacher).

### Decided by the main agent on the engineer's delegation (unattended run)

Each point below is "decided by the main agent on the engineer's delegation (unattended run)". The numbers are those of `clarify.md`. design.md "Decisions to check" gives the reason and the undo of each.

**Engineer must look: D1, D5, D11 and D15.**

- **D1 A 400 at `mediaIds[i]` is shown under photo i (Engineer must look).** `web-student-content` R4 is MODIFIED (copied whole from `main`): the frame maps an entry at `mediaIds[i]` like one at `answer[i]` (unit i, with the index rule of R4-S17), through `answerProblem` in `api/studentLessons.ts`; new scenario R4-S20. The generic banner of the voice recording (#479 D13) would contradict the issue's written scope. No open PR touches `web-student-content`, `ui/AnswerFrame.tsx` or `api/studentLessons.ts`.
- **D5 `web-course-students` R6 and its tests (Engineer must look).** No catalogue code stays unregistered after this change and after #540, so R6-S2 and R6-S4 use `video` (registered, no `AnswerResult`, never answerable) in their Playwright parts and a stub registry with no `photo-answer` entry in the Vitest part; R6-S4 gains a Vitest case with that stub registry and an untitled `photo-answer` item (heading "Photo answer" / «Ответ фотографией», then the result line only), so "a catalogue code with no registry entry takes its catalogue name" stays proven. R6 is copied whole from `main`; `ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx` and `e2e/studentResults.spec.ts` swap the fixture code and the expected catalogue name, with no assertion dropped and no THEN weakened (a run decision). Undo: none short of dropping the entry.
- **D11 "Remove photo" acts at once, with no confirmation (Engineer must look).** It only edits the unsent list: nothing is deleted on the server until the next Send, and the original stays on the device. This departs from design-code "Danger and Delete always confirm" and the checklist's confirm-or-undo rule; the critic checks it. Variant `secondary`.
- **D2** A GIF is refused before `prepareImage` with the unsupported-type message, as the student `MediaUpload` does.
- **D3, D8** The full size opens as a link `target="_blank"` to `/api/media/{id}` per thumbnail, as the Image type does; no dialog viewer, no lightbox, no new component or token.
- **D4** `web-media` is unchanged; the Safari WebP point of the #480 comment (a re-encoded PNG over 10 MB) moves to the follow-up issue #1044.
- **D6** `web-content-items` R12-S8 keeps its `photo-answer` GIVEN with a test registry that has no entry for it; R13-S4 lists the 19 production codes and no longer names a fixture that registers `photo-answer`; `web-content-items` R3-S31 is generic ("a type with no registry entry") and stays unmodified, its Playwright test swaps the fixture code to one that is in neither the catalogue nor the registry.
- **D7** `web-item-voice-recording` R1, `web-item-audio` R1, `web-item-image` R1, `web-item-sort` R4 and `web-item-word-box` R4 are MODIFIED, each copied whole from `main`, changing only the text that names "Voice recording" as the last or only entry; the new wording names no last entry, so a later type does not need to change them again.
- **D9** "Number of photos" is a native select 1 to 5, default 1.
- **D10** A busy tile (preparing, uploading) shows only "Cancel", which aborts and removes the tile; a settled tile (uploaded, failed) shows "Remove photo".
- **D12** A per-photo error is a `FieldError` in its tile with "Try again" and "Remove photo" under it; list-level messages (extra files, the Send check) stand under the grid.
- **D13** One always-rendered polite `LiveStatus` announces events; the extra-files note is an always-rendered neutral `StatusMessage` (no local copy of it).
- **D14** The list starts from the stored `answer.mediaIds` (canonical UUIDs) as uploaded tiles; there is no "unsent changes" note, because the View cannot know that a send happened and the note would be false afterwards. The duplicate of the frame's sent result is accepted.
- **D15 A fixed 4:3 thumbnail frame for photos (Engineer must look).** A local frame with existing tokens, shared by the View and `AnswerResult`, `loading="lazy"` for stored images. It departs from design-code "an image keeps its own aspect ratio ... with the 4:3 frame only until it has loaded" (the frame stays 4:3 with `object-fit: contain`, so a grid of mixed portrait and landscape photos does not jump) and uses `--thumbnail-width`, the token table's "picture thumbnail in the builder editor", for the photo tiles; no token changes.
- **D16** Own error keys `items.photoAnswer.errors.*`; reused: `media.upload.cancel`, `ui.tryAgain`, `items.editor.preview.empty`, `studentLesson.result.unchecked`.
- **D17** Both pickers everywhere, a desktop included. **D18** No counter in the preview: it is the prompt and the disabled "Take or choose a photo".
- **D19** Both inputs `accept="image/*"` (never `image/heic`); "Take a photo" has `capture="environment"` and no `multiple`; "Choose from device" has `multiple` and no `capture`; `input.value` is reset after each pick; a pick of more than the free slots takes the first ones and announces that the rest were not added.
- **D20** An answer with more stored photos than the current `maxPhotos` (`itemChanged`): the pickers are disabled, a neutral note shows from mount, and `check` returns `TOO_MANY`, marking the first "Remove photo".
- **D21** Photos are prepared one at a time; an upload may overlap the next preparation; uploads abort on unmount and `onAnswer` is never called after the unmount; `mediaIds` follow the shown order.
- **D22** A removed or cancelled upload stays as an orphan file in the quota until the backend's cleanup (there is no student delete endpoint); accepted.
- **D23** `web-item-photo-answer` is added to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh` and `items.placeholder.photo-answer` to `en` and `ru`, both as tasks of the code phase.

### Code phase (run decisions, decided by the orchestrator on the engineer's delegation, unattended run)

- **C1** R2-S11 and the design.md focus table: focus on the end of a busy tile (an upload or a preparation that ends while focus is on its "Cancel") goes to that tile's "Remove photo" or "Try again" (`.agents/reports/ui-item-photo-answer/code-gate-reviewer-1.md` F1; `.agents/reports/ui-item-photo-answer/frontend-spec-critic-3.md` F14 and F15: one rule per transition, P1 to P2 keeps focus on "Cancel", and the first tile that ended takes focus; `.agents/reports/ui-item-photo-answer/frontend-spec-critic-4.md` F16: a P1 to P2 move is not an end, it keeps focus on "Cancel" when focus is there, moves nothing when focus is on `<body>` or elsewhere, and does not count for the first tile that ended).
- **C2** design.md L7 text ("Send" shows no `FieldError`) and the shot list (`send-over-limit.png`, `send-failed-final.png`, L9 not shot) corrected (`.agents/reports/ui-item-photo-answer/visual-reviewer-1.md` F6, F7).
- **C3** The existing tests changed under D5-D7 (29 files), checked by `.agents/reports/ui-item-photo-answer/reviewer-1.md` (F1 medium, the R2-S3 viewport, fixed in 653061368) and `reviewer-2.md` (closes F1); no assertion dropped, the picker viewport heights raised by an estimate of 100 px.
- **C4** The Russian copy adds U+00A0 after one-letter words beyond the Copy table (web-client R15-S5).
- **C5** `items/image/project.ts` exports `CANONICAL_UUID`, and the files `mark.ts`, `tile.ts`, `testKit.ts` are added beyond decision 1 (no behaviour change).
- **C6** Under a held `PUT` no busy or failed tile can exist (the check blocks a pending send), so the busy tile's enabled "Cancel" under D is proven by Vitest on the View only (R2-S9).
- **C7** Flaky tests not caused by this PR, seen under machine load, are commented on #969 (Vitest) and #817 (e2e phone-safari).
- **C8** Two plain merges of `origin/main` (07812d734, a2880ee3f) kept both sides of the `FRONTEND_CAPABILITIES` conflict; main changed none of the requirements this change modifies.
- **C9** The busy tile's quiet "Cancel" keeps the inset label of every quiet button (`.agents/reports/ui-item-photo-answer/visual-reviewer-1.md` F2 not applied): putting the label on the tile's edge needs a negative margin that puts the button box 8 px outside the tile, which R2-S12 forbids (each tile's controls inside the tile); the spec wins (C0). Undo: a spec change of R2-S12 and the margin (`.agents/reports/ui-item-photo-answer/frontend-implementer-7.md` D1).
- **C10** The R2-S9 e2e does not assert that focus stays off `<body>` while the `PUT` is held: the frame's own "Send" disables itself and loses focus, which is `AnswerFrame` behaviour outside this change (added to #1051); the View's part is asserted in its unit test (`frontend-implementer-7.md` D2).
- **C11** The guard in `usePhotoList.ts` `ended()` that leaves a pending action focus alone when focus is on `<body>` (`if (pendingFocus.current !== null && rival === null) return`) is kept although no test reaches it: a discrete React event commits and its layout effect takes the pending focus before an end's promise callback runs, so it is a defensive guard, not a tested path. Kept because removing it is production code for no observed effect; undo: delete the line (`.agents/reports/ui-item-photo-answer/frontend-implementer-8.md`, code-gate-reviewer-2 F8).

### Lessons of #479 applied to this spec

Each is a finding of the voice recording's reviews that this spec answers up front (no decision is taken here): one state table per photo and per list in design.md, and every scenario of a state checked against it (code-gate F8: a control that one scenario used and another disabled); a closed list of inputs with a stated result for each (spec critic F5); the value a View reports is a pure function of the list, so a stale stored value is never sent (F4, F12); an async result after the unmount is stated (F3); live regions through one cleared-and-rewritten `LiveStatus` (F7); no roleless copy of `StatusMessage` (code-gate F7); every existing test that changes is listed by file (F8, F17); the shot of a keyboard-pressed "Send" shows the focus ring (visual F5); every state has a shot (visual F4).

### Readings where the issue and the log are silent (not decisions; each is one line to change)

1. The outline row text is the first non-blank line of the prompt as written (as Written answer); with a blank prompt the row shows the type name alone.
2. `project` drops a `maxPhotos` that is not an integer from 1 to 5; a View with no usable `maxPhotos` (the backend always sends one) shows the prompt and no counter, and both pickers are natively disabled (nothing can be added).
3. A stub payload with no valid `maxPhotos` makes the Editor's select show a leading empty option; otherwise the select never shows a number the payload does not hold. The check's codes follow the backend: absent or `null` `REQUIRED`, an integer outside 1 to 5 `INVALID_FORMAT`, any other value `INVALID_TYPE`.
4. An upload answered 404 or any status not listed in the issue is the generic retryable message ("The photo could not be uploaded. Press “Try again”."); there is no dedicated copy for a closed lesson (the frame handles a 404 of the `PUT`).
5. Only the unit paths `answer[i]` and `mediaIds[i]` are read from a 400 of the `PUT`; a 400 at `mediaIds` alone (a list-level `TOO_LONG` after a race with the teacher's edit) is still the generic banner; the client's `TOO_MANY` check makes it unreachable in the normal order.
6. "Remove photo" on a stored photo sends nothing; the file is unlinked by the backend at the next Send (item-photo-answer R2).
7. The over-limit note does not name the new limit (the counter does): "The teacher lowered the number of photos. Remove {{count}} photo to send again." (a plural by the number to remove; the researcher's draft "now allows {{max}} photos" read "1 photos" for one).
8. A failed or final tile takes one slot of the counter until it is removed; a stored image that fails to load counts as uploaded.
9. Two Photo answer items on a page are independent; a second tab is out of scope.
10. When the Send check finds both a failed tile and a busy one, the message and the mark name the failed tile (its "Try again", or its "Remove photo" when the failure is final); the researcher's table marked the busy "Cancel" while naming the failed text, which would say one thing and mark another.

## Research

Three angles, decided by the orchestrator in an unattended run. `frontend-researcher-1` (`.agents/reports/ui-item-photo-answer/frontend-researcher-1.md`): the whole UI of the type, the state tables, the copy, the visual plan, the shot list and the live-check items. `researcher` (code): the registry contract of an answerable type, the answer frame and its handling of a 400, `prepareImage`, `uploadMedia`, the archived Image and Voice recording changes, the existing tests that change and the last scenario IDs; the result is in `clarify.md` (`web-media` and the frame need no change; `web-student-content` R4 and `web-course-students` R6 do, D1 and D5). `researcher` (web): `capture`, `accept` and `multiple` across iOS Safari, Android Chrome and desktop, HEIC, orientation, `setInputFiles` on the three projects, object URLs under the CSP; the result is in `clarify.md`. Overlap check (2026-12-24): the open PRs #1043, #1042, #1041 and #997 touch none of `web-content-items`, `web-course-students`, `web-media`, `web-student-content` and `web-item-*`.

## Why

The backend type `photo-answer` (#237), the upload (#476, #546), the catalogue (#545), the student lesson and its answer frame (#135) are done, but no teacher can add a photo item and no student can answer one with photos (#480).

## What Changes

- The registry entry `photo-answer` (nineteenth, appended last in `ITEM_TYPES`; group "Recorded answers"): `initialPayload`, `outlineText`, Editor, `project`, View, `answerBody`, `check` and `AnswerResult`; no `draftPayload`, no `draftFocus`.
- The Editor: Task, "Number of photos" (a select), the check and the messages of a 400; the preview with a disabled "Take or choose a photo".
- The View: a list of photo tiles filled by two pickers, prepared one at a time, uploaded as they are chosen, with per-photo progress, "Cancel", "Try again", "Remove photo" and a tile error; the value it reports to the frame; the checks of the frame's "Send".
- The `AnswerResult` and its thumbnail viewer (a link per thumbnail), exported for the milestone 03 pages.
- `api/studentLessons.ts` `answerProblem` reads `mediaIds[i]` like `answer[i]` (D1); `web-course-students` R6 gets another fixture code (D5); the strings in `en` and `ru`; no new token, icon or dependency; no `.agents/design/` edit.

## Capabilities

### New Capabilities

- `web-item-photo-answer`: R1 editor and preview; R2 choosing and removing photos; R3 uploading, errors and the sent state; R4 result view for the student after a reload and for the teacher.

### Modified Capabilities

- `web-content-items`: R2 (S2, S4, S9, S19, S20, S21 and S32 name the entry, the group and the counts; S33 new), R7 (S1 the lists; S20 new), R12 (S6, S8, S9) and R13 (S4), each copied whole from `main` with Photo answer added.
- `web-student-content`: R4 (the unit path `mediaIds[i]`; S20 new), copied whole from `main`; "Gap fill is the first type." leaves the requirement text to keep it under 500 characters.
- `web-course-students`: R6 (S2, S4) only, the fixture code `photo-answer` becomes `video` (D5).
- `web-item-voice-recording` R1, `web-item-audio` R1, `web-item-image` R1, `web-item-sort` R4 and `web-item-word-box` R4: each copied whole from `main`, only the text naming "Voice recording" as the last or only entry changes (D7).

`web-media`, `web-homework`, `web-content-items` R1, R3, R14, R15 and R21, `web-item-label-pictures` and `web-client` are not modified.

## Impact

Frontend only, no backend, API, migration or dependency change.

- New: `frontend/src/items/photo-answer/` with its tests, `frontend/e2e/itemPhotoAnswer.spec.ts`, its setup helper and a JPEG and WebP fixture helper under `frontend/e2e/`.
- Changed: `items/registry.ts` (the entry), `api/studentLessons.ts` (`answerProblem`), the `en` and `ru` bundles, `scripts/check-scenario-coverage.sh`; existing tests that count or list the types, use `photo-answer` as the unregistered code or assert the picker's last entry change as in design.md "Existing tests this change edits".

## Out of scope

- Any backend, `web-media`, frame (`ui/AnswerFrame.tsx`), `ui/MediaUpload.tsx` change; the Safari WebP re-encode over 10 MB (#1044); a list-level message for a 400 at `mediaIds` (reading 5); a delete endpoint for an uploaded answer file (D22); a server thumbnail endpoint; a lightbox or a dialog viewer (D3); a "sent" signal from the frame and the removal of the duplicate thumbnails (D14); the teacher's verdict, comment and marks (#297, #421, #481, #482); the lesson preview page's own picker (it shows the disabled button); coordination of two items or a second tab; real camera, HEIC and permission prompts as test claims (live-check items).
