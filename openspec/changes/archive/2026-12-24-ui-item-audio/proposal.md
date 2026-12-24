# Audio item: editor and student view

## Clarifications

Unattended run (orchestrator mode). The issue's Scope, Contract and Decisions (#478) are the engineer's own and win over any point below. No question was put to the engineer; every point below was decided without an answer, as marked. The sources are `.agents/reports/ui-item-audio/clarify.md` (D1 to D17) and the main agent's brief.

### The engineer's written decisions (issue #478, "Scope", "Contract", "Decisions")

- The teacher adds an Audio item, uploads one MP3 or M4A (up to 30 MB) with the control of #476, listens to it in the editor with the same player, and edits an optional script (Markdown, up to 20000, with the usual preview) and the switch "Hide the script from students" (`scriptHidden`).
- Save is disabled while an upload runs; a missing file shows "Upload an audio file"; a 400 puts messages at `payload.mediaId|script|scriptHidden` (`INVALID_FORMAT` at `mediaId` shows "Upload the audio again").
- The student view (also the preview): a native `<audio controls>` with `preload="metadata"` that seeks (Range), the file name never shown; below it, when the script is not hidden, a "Show transcript" `<details>` with the script rendered by `Content`; no custom speed control (the browser's native menu is all there is); at 360 px the player is full width.
- "How students see it" shows that view; the outline row shows "Audio" and the first line of the script.
- Payload `{mediaId, script?, scriptHidden?}`; student projection `{url: "/api/media/<mediaId>", script?}` with no `script` key when hidden. One registry entry (`Editor`, `project`, `View`) with `initialPayload` `null` and a `draftPayload` without `mediaId`; #578 builds the draft. UI strings in `en` and `ru`; every control works by keyboard; no horizontal scroll at 360 px. The word "transcript" appears only in student copy. Audio is the native `<audio controls>` only, no speed choice. Out of scope, not planned: choosing a file uploaded earlier.
- Size: 4 requirements, one page: R1 upload and script fields, R2 errors, R3 player and transcript, R4 preview and outline row.

### Decided by the main agent on the engineer's delegation (unattended run)

Each point below is "decided by the main agent on the engineer's delegation (unattended run)". The numbers are those of `clarify.md`. No stop-list item arose: `web-media` is unchanged, no token is added, nothing under `.agents/design/` is edited, no dependency is added.

**Engineer must look: D1, D2, D6, D8 and D18.**

- **D1 Failed load (frontend-researcher Q2).** The player is the native one only: no own error message and no retry. The issue asks for none and says "native `<audio controls>` only". This departs from the Image item (its message and retry) and from the researcher's recommendation. Undo: add an `error` listener with `ErrorWithRetry` as Image does.
- **D2 Script line breaks (Q6).** No hint about `Content` joining single line breaks (`breaks: false`): a script written one line per speaker renders as one paragraph unless the turns are separated by an empty line. Undo: add a hint under the script field. Live-check item.
- **D6 The switch (Q4).** `scriptHidden` is a native checkbox (`Choice type="checkbox"`) labelled "Hide the script from students", with no hint; the issue's word "switch" does not mean a custom track. Reason: no switch component or token exists, and a new one would need tokens (stop list). Undo: build a switch component in a later change.
- **D18 Non-audio file (code phase).** R1-S3 cannot say that the control checks the audio type in the browser: `web-media` (R1, R3-S4) and `ui/MediaUpload.tsx` check the type in the browser only for images, so for audio any picked or dropped file is sent as the browser gives it and the server's 415 `UNSUPPORTED_FILE_TYPE` shows "Use MP3 or M4A" («Выберите MP3 или M4A»). R1-S3 now says that; `web-media` and `MediaUpload` are unchanged. Undo: a later change adds a client-side audio type check to `MediaUpload` and `web-media`, then R1-S3 can go back to "sends nothing".
- **D8 Outline row (Q7).** The text is the first non-blank script line as written (no Markdown stripping); with no script the row shows "Audio" alone; no audio length. This departs from `.agents/design/design-code.md:364` ("metadata on the right (an audio length)"); on a conflict design-code wins, so the engineer decides. Reason: no duration exists in `UploadedMedia` or the payload, and probing metadata per outline row costs a media request per row. The option easiest to undo; no `.agents/design/` edit. Undo: a later change adds a duration (a backend field or a client probe) and shows it.
- **D3 No `draftFocus`, no `pageWidePaste` (Q1).** The audio control takes no paste (web-media R1-S7), so a new draft focuses the Title field. `web-content-items` R15 is not modified and R7-S18 stays ("only `image`").
- **D4 Replace (R-1).** After an upload the control is replaced by "Replace audio" with "Keep the current audio" in the open control, as Image; the player under it plays `/api/media/<id>`; the old file stays in the library.
- **D5 Player name (Q3).** The `<audio>` has `aria-label` = the catalogue's full name "Audio" / «Аудио» (no new string).
- **D7 The `<details>` marker (Q5).** The native marker and the summary "Show transcript" (the same text open or closed); no custom chevron. Undo: the quiet-action chevron summary of the researcher's option A.
- **D9 Player width (Q8).** `inline-size: 100%` of the container; the editor's upload area is capped by `--content-width`; no token.
- **D10 Russian copy (Q9).** «Текст записи» for the script field and «Показать расшифровку» for the student summary; a native-reader check is a live-check item.
- **D11 Projection.** `project(payload)` gives `{url, script?}` and drops `script` when `scriptHidden === true` or the script is blank (as the backend does); `View` works on the backend projection too (the share preview of #378). With no url (a draft preview before the upload) the box shows a muted line as Image's `previewEmpty`.
- **D12 Two players (O-4).** The editor's and the preview's players may play at once; accepted, no auto-pause; live-check item.
- **D13 Fixtures (O-5).** The browser tests use generated MP3 bytes with an ID3 prefix and an `ftyp M4A ` buffer for the upload path; no outside audio; playback, seeking and M4A decoding are live-check items.
- **D14 Modified requirements.** `web-content-items` R2, R7, R12 and R13 are copied whole from `main` with Audio added (seventeen entries); the new type adds no scenario ID there. No other capability is modified.
- **D15 `FRONTEND_CAPABILITIES`.** `web-item-audio` is added in `scripts/check-scenario-coverage.sh` in this change.
- **D16 Payload details.** The Editor never calls `onBusy` from a mount effect (Image decision 5); a blank script is dropped and never trimmed; `scriptHidden` is sent only as `true` (unticked: the key is dropped; a stored `false` loads as unticked). The backend accepts both forms. Undo: always send the boolean.
- **D17 Run rules.** The merge rule and the machine-load rule are written into tasks.md for the code phase.
- **D19 Existing tests edited (code phase).** The unit and e2e tests of design.md "Existing tests this change edits" gain Audio in every full type list, the count 17, picker indexes after Image shifted by one and picker viewport heights raised by 80 px; no assertion is dropped and no THEN changed. A fresh `reviewer` checks the diff against the scenarios (`.agents/reports/ui-item-audio/reviewer-<n>.md`). Undo: revert the test edits with the entry.
- **D20 WebKit's media floor (code phase).** WebKit's computed `min-width` of a native `<audio>` is 44px despite `min-inline-size: 0`; the R3-S1 Playwright test asserts `0px` on Chromium and `44px` on WebKit, which still fits 360 px. Reason: a user-agent floor, not this change's CSS; no CSS can lower it. Undo: assert `0px` only on Chromium. R4-S2 runs "at 80rem and wider" at 1920 px, as the Image e2e does, since the editor pane is under 50rem at 1280; R4-S4 runs at 1280 px, which is 80rem.

### Readings where the issue and the log are silent (not decisions; each is one line to change)

1. An open replacement that has given no new file (canceled or failed) does not block Save: the item keeps its stored file and the `PATCH` sends it (as Image).
2. "Upload an audio file." and "Upload the audio again." leave when a new file arrives; the script and checkbox messages stay until the next Save (as Image).
3. The success of an upload is announced "Audio uploaded." and moves focus to "Replace audio" only when focus was in the control or on `<body>` (as Image).
4. A hidden script still shows in the teacher's outline row and in the editor (the teacher sees the full payload); only the preview box and the student view drop it.
5. `payload.scriptHidden` has no message of its own: it shows the shared `fieldErrors` text under the checkbox (unreachable from the UI, kept so the footer-banner count rule of web-content-items R7-S13 is met).
6. A new `<audio>` element is mounted for each new `mediaId` (a key), so a replacement detaches the old element.
7. The group around the upload area carries the visible name "Audio file" («Аудиофайл», `media.upload.labelAudio`), as Image does with its own key.
8. The main spec lines "four groups ... sixteen entries" of web-content-items R2-S4 and R2-S21 become "seventeen"; R13-S4's "other 3 types" becomes "other 2 types" (voice recording, photo answer).

## Research

Two angles, decided by the orchestrator in an unattended run. `researcher-1`: the state of `main` (registry and the Image entry as the model, `draftFocus`, `MediaUpload` with `kind` audio, the media read endpoint and Range, student rendering, the web-content-items lines and last scenario IDs, the tests a new type changes, `FRONTEND_CAPABILITIES`): one registry entry like `items/image`, no backend or `web-media` change, `GET /api/media/{id}` supports Range; no open PR modifies `web-content-items` R2, R7, R12, R13, `web-media` or a `web-item-*` capability this change touches (checked again before this commit: `origin/main` moved by the `web-student-content` PR #936 only). `frontend-researcher-1` (`.agents/reports/ui-item-audio/frontend-researcher-1.md`): the whole UI of the type; where its recommendation differs from D1, D2 or D7 the decision wins.

## Why

The backend type `audio` (#230), the upload control (#476), the catalogue (#545), the student lesson (#135) and the draft flow (#578) are done, but no teacher can add an audio item and no student hears one (#478).

## What Changes

- The registry entry `audio` (seventeenth, appended last in `ITEM_TYPES`; group "Material" after Image): `initialPayload` `null`, `draftPayload` without `mediaId`, `outlineText`, Editor, `project`, View; no answer and no `draftFocus`.
- The Editor: the upload control (pick, drop), the uploaded file in a native player, "Replace audio", "Script (optional)" and the checkbox "Hide the script from students", a client check for a missing file, the messages of a 400.
- The View ("How students see it", the lesson preview and the student page): the native player and, when there is a script, the native "Show transcript" `<details>` over `Content`.
- Strings in `en` and `ru`; no new token; no `.agents/design/` edit.

## Capabilities

### New Capabilities

- `web-item-audio`: R1 type, upload and fields; R2 errors; R3 player and transcript; R4 preview and outline row.

### Modified Capabilities

- `web-content-items`: R2 (S2, S4, S19, S20, S21: the entry and the count), R7 (S1), R12 (S6, S9) and R13 (S4), each copied whole from `main` with Audio added.

`web-media`, `web-content-items` R15, `web-student-content`, `web-client` and the other `web-item-*` capabilities are not modified.

## Impact

Frontend only, no backend, API, migration or dependency change.

- New: `frontend/src/items/audio/` with its tests, `frontend/e2e/itemAudio.spec.ts`.
- Changed: `items/registry.ts` (the entry), the `en` and `ru` bundles, `scripts/check-scenario-coverage.sh`; existing tests that count or list the types change as in design.md "Existing tests this change edits". `ui/MediaUpload.tsx` is not edited.

## Out of scope

- Any answer, "Send" or result; any backend or `web-media` change; choosing a file uploaded earlier; a custom speed, download or volume control; an audio length in the outline row; an own message or retry for a failed load (D1); a hint about line breaks in the script (D2); a pause of one player when another starts (D12); voice recording by the teacher (#479).
