# Design: Photo answer item

## Context

The registry (`items/registry.ts`, 18 entries ending `audio`, `voice-recording`), the catalogue row `photo-answer` (group "Recorded answers", key `photoAnswer`, icon `tPhotoAnswer`, names and description, #545), the answer frame (`ui/AnswerFrame.tsx`, #135), `uploadMedia` (`api/media.ts`) and `prepareImage` (`media/prepareImage.ts`, #476), the media read `GET /api/media/{id}` (`Content-Disposition: inline`), Caddy's CSP `img-src 'self' blob:` (#546) and the backend type (item-photo-answer R1, R2: payload `{prompt, maxPhotos}`, answer `{mediaIds}`, 1 to `maxPhotos` distinct free image answer files, result always `unchecked`) exist. A type is answerable when its entry has an `AnswerResult` (`ui/LessonItemView.tsx`): the frame then draws the View in a `<form>`, its own "Send", the result line, the `AnswerResult` and "Answer again". The frame's `value` starts as the stored answer, `onAnswer` sets it, only `entry.check(value, content)` can stop a send, unit errors reach the View as `errors` and the frame focuses `[aria-invalid="true"]`. `answerProblem` (`api/studentLessons.ts`) maps only `answer` and `answer[n]`, so a 400 at `mediaIds[i]` is today the generic banner (#701). `AnswerResultItem` mounts `AnswerResult` on the teacher's results page, as the student page does. Closest twin: `items/voice-recording/` (an answerable type with an upload: `check`, the value protocol, `AnswerResult`, `LiveStatus`), and for the picture tiles `ui/MediaUpload.tsx` and `items/image/`. See proposal.md "Why".

## Goals / Non-Goals

Goals: the nineteenth entry with its Editor, photo list View and `AnswerResult` as the specs say; the `mediaIds[i]` mapping in the frame's API helper. Non-goals: proposal.md "Out of scope"; any change of `ui/AnswerFrame.tsx`, `ui/MediaUpload.tsx`, `web-media`, tokens, icons, `Content` and `.agents/design/`.

## Decisions to check (for the PR)

Each point is "decided by the main agent on the engineer's delegation (unattended run)" (proposal.md "Clarifications"). Numbers are those of `clarify.md`.

### Engineer must look

- **D1 A 400 at `mediaIds[i]` under photo i (a change of `api/studentLessons.ts` and `web-student-content` R4).** Question: the issue lists "400 at `mediaIds[i]` `INVALID_FORMAT`" among the errors under the control, but `answerProblem` maps only `answer` and `answer[n]`, so the frame shows the generic banner and every retry repeats the 400 (#701). Options: (a) read `mediaIds[i]` like `answer[i]`, the View marks tile i; (b) keep the generic banner as the voice recording did (D13 of #479). Choice: (a). Reason: (b) contradicts the issue's written scope (a stop-list item); (a) is one regular expression, the frame's own handling of a unit error does the rest (mark, focus, the generic banner for an index the View draws nothing for, R4-S17). `web-student-content` R4 is MODIFIED whole, new scenario R4-S20; its requirement text loses "Gap fill is the first type." to stay under 500 characters (no behaviour change). Undo: revert the regular expression and the scenario; the tile "rejected" is then unreachable. No open PR touches the frame, `api/studentLessons.ts` or `web-student-content` (#1041 touches only the i18n files).
- **D5 `web-course-students` R6 and its tests.** Question: R6-S2 and R6-S4 use `photo-answer` as a "registered catalogue code with no registry entry"; the entry now exists, and the catalogue has no other code without one (19 catalogue = 19 registry; #540 adds an answer to the registered `label-pictures`). Options: (a) use `video`, a registered type with no `AnswerResult` that is never answerable, in the Playwright parts and a stub registry with no `photo-answer` entry in the Vitest part; (b) another approach with a test-only registry. Choice: (a). Reason: `video` keeps R6's meaning with no other change (R6 copied whole; the heading "Video" / «Видео» instead of "Photo answer" / «Ответ фотографией»). The tests `ui/AnswerResultItem.test.tsx`, `pages/StudentResultsPage.test.tsx` and `e2e/studentResults.spec.ts` are changed existing tests: only the fixture code and the expected catalogue name change, no assertion is dropped and no THEN changes (a run decision; the critic checks that no scenario is weakened). Undo: none short of dropping the entry.
- **D11 "Remove photo" acts at once.** Question: design-code "Danger and Delete always open a confirmation dialog" and the checklist's "Destructive actions need a confirmation ... or an undo window". Options: (a) no confirmation, variant `secondary` (not `muted`: design-code "a delete that acts at once is never muted"); (b) a confirmation `Dialog` as "Record again" in #479. Choice: (a). Reason: removing a tile edits only the unsent list, nothing is deleted on the server until the next Send (the backend unlinks the removed files then), the original stays on the device, a retake costs seconds, and five dialogs at a phone are worse than one wrong tap; the focus goes to the counter line, so a double Enter cannot remove two photos. Undo: a `RestartDialog`-style confirmation for a stored (uploaded) tile.

### Routine

- **D2 GIF.** Q: `prepareImage` returns a GIF unchanged. Choice: refuse it before `prepareImage` with the unsupported-type message (the issue allows JPEG, PNG and WebP; the student `MediaUpload` does the same). Undo: drop the check.
- **D3/D8 Full size as a link.** Q: a viewer for the full size. Options: (a) a link per thumbnail in a new tab, as `items/image/View.tsx`; (b) a `Dialog` (its `--dialog-width` is 28rem, so a photo is not shown at full size and a wider dialog is a new token); (c) a new lightbox. Choice: (a). Reason: no new component, token or dependency, works inside `AnswerResult` standalone, native keyboard and pinch zoom. Cost: leaves the tab, no next or previous; acceptable for 1 to 5 photos. Undo: a lightbox in a later issue.
- **D4 `web-media` unchanged.** Q: the Safari WebP point (`canvas.toBlob('image/webp')` is not supported, so `prepareImage` re-encodes as PNG, which can pass 10 MB). Choice: not here; follow-up #1044 (milestone 14). Reason: it needs a MODIFIED `web-media` R4 and is not this type's scope; the server's 413 stays authoritative and the tile shows it. Undo: none needed.
- **D6 Fixtures that used `photo-answer`.** `web-content-items` R12-S8 keeps its GIVEN with a test registry that has no entry (R12-S9 already uses one); R13-S4 lists 19 production codes and the `dist` search of the fixture marker (the fixture registers every catalogue type with a stub, so it names no `photo-answer` and needs no edit); R3-S31 is generic and unmodified, its Playwright test and `e2e/items.spec.ts:2444` use a code that is in neither the catalogue nor the registry. Undo: none.
- **D7 Requirements that name the last entry.** `web-item-voice-recording` R1, `web-item-audio` R1, `web-item-image` R1, `web-item-sort` R4 and `web-item-word-box` R4 are MODIFIED, each copied whole from `main`, changing only the text that names "Voice recording" as the last or only entry; the new wording names no last entry (R2-S20 of `web-content-items` carries the whole Tab order), so a later type adds nothing here. The tests `items/wordBox/registered.test.tsx`, `items/sort/registered.test.tsx`, `items/image/entry.test.tsx`, `items/audio/entry.test.tsx` and `items/voice-recording/entry.test.tsx` change their expected last entry only (an approved test changed under the run decision). Undo: none short of dropping the entry.
- **D9 "Number of photos" is a native select.** Q: a numeric input like the voice recording's time limit, or a select. Choice: a select 1 to 5, default 1 (refactoring-ui-patterns "prefer a native `<select>` for choosing one value"; critique Nielsen 5 "constraints that prevent invalid input"). Reason: no invalid value is reachable, so a `payload.maxPhotos` error appears only for a stale payload or a stubbed 400, and the mapping still exists. Undo: a `TextInput` with the check and three messages.
- **D10 One removal control per tile at a time.** A preparing or uploading tile shows only "Cancel", which aborts and removes the tile; an uploaded or failed tile shows "Remove photo". No "cancelled" tile state. Undo: a cancelled state with "Try again" and "Remove photo".
- **D12 Where errors show.** A per-photo error is a `FieldError` in the tile with its buttons under it; list-level messages (extra files, the Send check) stand under the grid. Reason: the message sits beside the photo it names (Nielsen 9). Cost: a tile with a long error is tall at 160 px (nothing is reserved). Undo: one message list under the grid.
- **D13 Announcers.** One always-rendered polite `LiveStatus` (set to the empty string and written in a later task) announces events with no visible text; the extra-files note is an always-rendered neutral `StatusMessage` whose own status region is its announcer; no local copy of `StatusMessage` is made (#479 code-gate F7). Undo: a roleless local note.
- **D14 The list starts from the stored answer; no "unsent changes" note.** The View reads `answer` once at mount and fills the list with the canonical-UUID entries as uploaded tiles; later changes of the prop are ignored. The View cannot know that a send happened, so a note "Your changes are not sent yet" would be false after a send (#479 F2). The duplicate of the frame's sent result is accepted. Undo: a "sent" signal from the frame (a frame change; the follow-up that also removes the duplicate).
- **D15 Thumbnail frame.** A local fixed 4:3 frame (existing tokens: `--thumbnail-width`, `--color-surface-sunken`, `--color-divider`, `--radius`, `object-fit: contain`, the `tImage` placeholder), shared by the View and `AnswerResult`, not `items/image/ImageFrame` (which switches from 4:3 to the photo's own ratio on load, so a portrait photo would grow the tile by about 90 px and its failure state is a full banner). Undo: reuse `ImageFrame`.
- **D16 Own error keys.** `items.photoAnswer.errors.*`, each a sentence with a full stop saying what happened and what to do, "photo" not "file"; the existing `media.upload.*` texts have no full stop and mostly no fix. Reused: `media.upload.cancel`, `ui.tryAgain`, `items.editor.preview.empty`, `studentLesson.result.unchecked`. Undo: reuse `media.upload.*`.
- **D17 Both pickers everywhere.** On a desktop `capture` is ignored, so "Take a photo" opens the same file chooser as "Choose from device" (inferred, live check LC5); a hybrid iPad or touch laptop has a camera and `pointer: fine` cannot tell. Undo: hide "Take a photo" under `(pointer: fine) and (hover: hover)`.
- **D18 No counter in the preview.** The preview is the prompt and the disabled "Take or choose a photo", as the issue says (the researcher's muted counter is dropped). Undo: add the counter.
- **D19 Inputs.** Both `accept="image/*"` and never `image/heic` (iOS then usually converts a HEIC to JPEG at the pick; a HEIC from Files or Android can still arrive and `prepareImage` rejects it); "Take a photo" `capture="environment"`, no `multiple`; "Choose from device" `multiple`, no `capture` (`multiple` has no maximum, so the View takes the first free-slot files and says the rest were not added); `input.value` reset after each pick. Undo: an explicit `accept` list.
- **D20 More stored photos than the limit.** After the teacher lowers `maxPhotos`: pickers disabled, a neutral note from mount, `check` gives `TOO_MANY` (the backend would answer `TOO_LONG` only), the mark on the first "Remove photo". Undo: let the backend refuse.
- **D21 One preparation at a time.** `prepareImage` decodes with `createImageBitmap` and a canvas; five 12 MP decodes at once can exhaust an iPhone's memory. Photos are prepared in a queue in shown order; an upload may run while the next one prepares. Undo: parallel preparation.
- **D22 Orphan files.** A removed or cancelled upload stays in the student's 200 MB quota until the backend's cleanup (media-files has no student delete endpoint); five cancel and retake cycles use up to 50 MB. Accepted; no screen says a file was deleted.
- **D23 `FRONTEND_CAPABILITIES` and the placeholder** are tasks of the code phase (`scripts/check-scenario-coverage.sh` line 36 does not list `web-item-photo-answer`; `items.placeholder.photo-answer` is missing in `en` and `ru`). Undo: not applicable.
- **Readings 1 to 10 of proposal.md** (outline text, an unusable `maxPhotos`, the select's empty option, a 404 on upload, the unit paths read from a 400, a stored removal, the over-limit copy, a failed tile's slot, independent items, failed before busy in the Send check). Each is one line to change.

## Decisions

1. **Files**, all new under `frontend/src/items/photo-answer/`: `entry.tsx`, `Editor.tsx`, `messages.ts` (the Editor's check and the 400 mapping), `limits.ts` (`MIN_PHOTOS` 1, `MAX_PHOTOS` 5, `DEFAULT_PHOTOS` 1), `project.ts` (`project`, `outlineText`), `check.ts`, `View.tsx` (the picker shell, the counter, the grid and the notes), `usePhotoList.ts` (the list as a reducer plus the preparation queue and upload effects), `PhotoTile.tsx`, `Thumb.tsx` (the 4:3 frame), `PhotoViewer.tsx` (the thumbnail links: the viewer `AnswerResult` is made of), `AnswerResult.tsx`, `*.module.css`, tests, `frontend/e2e/itemPhotoAnswer.spec.ts`, `frontend/e2e/photoAnswerSetup.ts` (modelled on `voiceRecordingSetup.ts`) and a JPEG and WebP buffer helper next to `pictureFiles.ts`. The entry is appended last in `ITEM_TYPES` (nineteenth, index 18); `mediaUrl` and the canonical-UUID test come from `items/image/project.ts` (shared, no behaviour change). `api/studentLessons.ts` `answerProblem` also reads `mediaIds[i]` (D1).
2. **The entry.** Code, names and icon from `catalogueRowOf('photo-answer')`; `initialPayload: () => ({prompt: i18n.t('items.placeholder.photo-answer'), maxPhotos: 1})` (a new object each call; the UI language whatever `lang` is, as free-text); no `draftPayload`, no `draftFocus`; `answerBody: (value) => ({mediaIds: value.mediaIds})`; `check`; `AnswerResult`.
3. **The Editor** is the voice recording's twin without the text field: it holds the task text and the number, emits `{prompt, maxPhotos}` on change and never on mount, re-derives the fields from the payload only when it no longer matches what they emit, registers one check (`payload.prompt` `REQUIRED`; `payload.maxPhotos` `REQUIRED` for absent or `null`, `INVALID_FORMAT` for an integer outside 1 to 5, `INVALID_TYPE` for any other value, as the backend reports them), and builds the messages once per set of errors from the snapshot of the Save press. The select's options are 1 to 5 plus, only while the payload holds no valid number, a leading empty option. It never calls `onBusy`.
4. **The list.** The View's state is one ordered list of tiles `{key, state, progress, mediaId?, error?}` where `state` is `preparing | uploading | uploaded | failed | rejected`, a reducer driven by events (`pick`, `prepared`, `progress`, `uploaded`, `failed`, `cancel`, `remove`, `retry`, `rejected`, `unmount`). It is filled at mount from `answer.mediaIds` (canonical UUID entries as `uploaded`) and never re-filled. A pick takes the first `free` files (`maxPhotos` minus the tiles), the rest produce the note; a GIF and anything `prepareImage` rejects with `UnsupportedImageError` is `failed` with the final kind `unsupported`. A queue prepares one tile at a time in shown order; the prepared blob is uploaded at once with `uploadMedia('/api/student/media', blob, {onProgress, signal})` (a type-local constant, as the voice recording does), one `AbortController` per tile. `ApiError.status` and `.limitBytes` choose the error kind (413 with and without a limit, 409, 415 final; no status = network and any other status generic, both retryable); there is no client size constant. The abort rejection is not an error. The thumbnail of a fresh photo is an object URL of the prepared blob made once per photo in an effect (StrictMode), revoked on removal, cancel and unmount; a stored photo's is `/api/media/{id}`. The unmount aborts every request, ignores late settlements and never calls `onAnswer`.
5. **The value and the check.** The View reports `onAnswer` on every change of the list and never at mount: `null` for an empty list, `{pending: true}` while any tile is not `uploaded` (`preparing`, `uploading`, `failed`, `rejected`), `{mediaIds}` in shown order when every tile is `uploaded` (a stored photo whose image fails to load counts as uploaded). `check(value, content)` returns `{0: ['REQUIRED']}` for `undefined`, `null` or no ids, `{0: ['NOT_ATTACHED']}` for `{pending: true}`, `{0: ['TOO_MANY']}` for more ids than `content.maxPhotos`, nothing otherwise. The View picks its text and its marked control from the list: `REQUIRED` marks "Take a photo"; `NOT_ATTACHED` with a failed tile gives the FAILED text and marks the first failed tile's "Try again" (its "Remove photo" when final), otherwise the BUSY text and the first busy tile's "Cancel"; `TOO_MANY` marks the first "Remove photo". `errors[i]` holding `INVALID_FORMAT` turns tile i into `rejected` (a final failure) and reports `{pending: true}`. The mark and the message leave at the next action on the list. The value is a pure function of the list, so a stale stored value is never sent (#479 F4, F12).
6. **`AnswerResult`** returns `null` unless the answer is an object whose `mediaIds` is an array holding at least one canonical lowercase UUID; otherwise a `role="group"` named by the visible label "Sent photos" over `PhotoViewer` of the canonical ids (a `<ul>` of links `target="_blank" rel="noopener noreferrer"` to `mediaUrl(id)`, thumbnail `alt=""`, caption "Photo n", link name from `result.open`, `loading="lazy"`). It reads its props only; `AnswerResult` and `PhotoViewer` are exported from the module.
7. **`project` and `outlineText`** as R1-S1 and R1-S2 say; both total over `null`.
8. **The View without `onAnswer`** (the preview, the lesson preview page) renders the prompt through `Content` and a natively disabled "Take or choose a photo"; it never touches `<input type=file>`, `URL.createObjectURL`, `prepareImage` or `uploadMedia`.
9. **Tests.** Vitest with a `FakeXhr` (`ui/MediaUpload.test.tsx` has one), `prepareImage` and `URL.createObjectURL` stubs (`vi.mock('../../media/prepareImage')` or `prepareImageWith` with an engine stub) for every state of the tables, the value protocol and the unmount; Playwright `frontend/e2e/itemPhotoAnswer.spec.ts` on the three projects against the real backend, files fed to the inputs with `setInputFiles` (PNG from `pictureFiles.ts`, a new JPEG and WebP buffer helper; an undecodable file as in `mediaUpload.spec.ts:701`), held and failed uploads by `page.route` and `e2e/fixtures/fakeXhr.ts` `installFakeXhr`; the camera, the permission prompt, iPhone HEIC and a phone's memory are live-check items, never test claims. Playwright 1.64 `setInputFiles` works with `capture` and `multiple` on all three projects (`e2e/itemAudio.spec.ts:205`, `e2e/itemImage.spec.ts:193,198` use it).
10. **Merge and sharing.** The picker lists, counts and i18n keys are shared with other open changes; the merge rule of tasks.md covers it.

No new dependency. No Flyway migration. No new token, icon or `.agents/design/` edit.

## Existing tests this change edits

Rule: every full list of types gains "Photo answer" in its place (the fifth group "Recorded answers", after "Voice recording", last) and every count of registered types goes from eighteen to nineteen; the picker's last entry is now "Photo answer"; picker indexes before it are unchanged, the new entry is index 18; picker viewport heights are raised for the nineteenth entry with a margin for Linux fonts (the implementer measures). Each is a changed existing test whose assertions and THEN stay: only the list, count, index, height, expected last entry or fixture code changes (a run decision, as in #479); no assertion is dropped and no THEN weakened. The implementer confirms the list by grep (`ITEM_TYPES`, `toHaveLength(18)`, `all[17]`, `nth(17)`, `Voice recording`, `'voice-recording'`, `'photo-answer'`) and by the full suite; the research found these.

- Unit, counts and lists of types (18 to 19): `items/registry.test.tsx` (the code list), `items/testOnlySetup.test.ts` (R13-S4: the 19 codes), `ui/ItemPicker.test.tsx` (R2, R7, R12 lists; lines 797, 822 and 942 use `photo-answer` as a stub entry code on a stub registry, expected safe, checked), `pages/ItemEditor.test.tsx` (R7-S1 lists; lines 459 to 486 R12-S8, see below), `ruPages.test.tsx` (R2-S19: the Russian lists), `items/{video,link,embed,labelPictures,image,audio,sort}/entry.test.tsx` and `items/{reorder,true-false,wordBox,free-text}/registered.test.tsx` (`toHaveLength(18)`, `all[17]`, `last:` of the audio and image entry tests, the code lists), `items/voice-recording/entry.test.tsx` (its position and "not the last entry" lines).
- Unit, the tests that assert the last entry of the MODIFIED main-spec requirements (D7): `items/wordBox/registered.test.tsx` (web-item-word-box R4-S1), `items/sort/registered.test.tsx` (web-item-sort R4-S1), `items/image/entry.test.tsx` (web-item-image R1-S1), `items/audio/entry.test.tsx` (web-item-audio R1-S1), `items/voice-recording/entry.test.tsx` (web-item-voice-recording R1-S1): the expected last entry becomes "Photo answer" (or the line is dropped where the MODIFIED scenario no longer names it); the test titles keep their scenario IDs.
- Unit, the fixture code of D5 and D6 (`photo-answer` becomes `video`, expected name "Video" / «Видео», or a stub registry with no entry): `ui/AnswerResultItem.test.tsx` (lines 165 to 196), `pages/StudentResultsPage.test.tsx` (lines 434 to 472), `pages/ItemEditor.test.tsx` (R12-S8: a test registry with no `photo-answer` entry).
- E2E: `e2e/items.spec.ts` (the count 18 to 19, the last entry, `nth(17)` lines 2680 to 3639 where they index by the last entry, viewport heights, and line 2444 R3-S31 the unregistered fixture code), `e2e/itemWordBox.spec.ts` (lines 2084 to 2165: height, count, last), `e2e/itemSort.spec.ts` (lines 430 to 433: the Tab order ends at "Voice recording", becomes "Photo answer"), `e2e/russianFit.spec.ts` (lines 551 and 614 to 665: R2-S19, the fifth group's entries), `e2e/studentResults.spec.ts` (lines 760 to 766, 1681 and 1696: the D5 swap), `e2e/studentSetup.ts` (only if it counts or lists types; the research found no such line).
- Unit, the mapping of D1: `api/studentLessons.test.ts` (`answerProblem` gains a `mediaIds[i]` case; existing cases unchanged) and `ui/LessonItemView.test.tsx` or the frame test where R4-S10 and R4-S17 live (R4-S20 is new there).
- No change expected (the research found no reference; the implementer confirms by grep): `e2e/itemReorder.spec.ts`, the gap-fill tests (`items/gapFill/*`, `e2e/itemGapFill.spec.ts`), `e2e/itemDropdown.spec.ts`, `e2e/parts.spec.ts`, `e2e/rail.spec.ts`, `e2e/studentLessonsFit.spec.ts`, `e2e/teacherHomeworkFit.spec.ts`, `pages/EditHomeworkDialog.test.tsx`, `pages/LessonPage.test.tsx` and `ui/ItemRows.test.tsx` (they use `voice-recording` as an unrelated stub code), `ui/icons.test.tsx` (the icon table already has `t-photo-answer`), `items/catalogue.test.ts` and `e2e/fixtures/typeCatalogue/` (they build from the catalogue), `ui/AnswerResultItem` itself, `StudentResultsPage` itself.
- The list may be incomplete: the implementer runs the suites and names any other edit in the PR under the same rule.

## UI design

### Screens touched

- The teacher's lesson page: the type picker (the group "Recorded answers" gains "Photo answer"), the outline row, the editor pane (a new Editor) and "How students see it".
- The lesson preview page: the same View with a disabled "Take or choose a photo".
- The student's lesson page: the photo list inside the answer frame, and after a reload the frame's result block with the sent photos.
- The teacher's results page: the result under the item heading (the same `AnswerResult`; the page is not edited).

### Layout (desktop and 360 px)

- **Editor** (one column, `--space-block` apart, as `items/voice-recording/Editor.module.css`): Title, Task (text area, six rows), "Number of photos" (a select `--answer-width` wide, hint under it), footer. The preview is sticky at the right from an editor of 50rem (`@container editor`), under the editor below it. One column at 360 CSS px.
- **Student item** (column `--reading-width`, `--space-group` apart): item title (`LessonItem` heading), the prompt through `Content`, a `ButtonRow` with the two pickers (secondary, own width, wrap at 360), the counter line, the limit or over-limit note when it applies, the extra-files note, the grid of tiles, then the frame's "Send" row and result block (`--space-block`). No `Panel` or card wraps the pickers or the grid; the thumbnail frame is the only edge.
- **Grid**: `grid-template-columns: repeat(auto-fill, minmax(min(var(--thumbnail-width), calc(50% - var(--space-group) / 2)), 1fr))`, gap `--space-group`, `align-items: start`: three per row in the 40rem column, exactly two at 336 px (360 minus the 2 x 12 page padding) and still two at 296 px (320 reflow). The `min()` inside `minmax()` is verified in WebKit (`phone-safari`) when built.

```
 Item title
 Prompt text through Content ...
 [ Take a photo ] [ Choose from device ]
 Photos: 2 of 3
 +----------+ +----------+
 | thumb    | | thumb    |      <- 4:3 frame, object-fit: contain
 +----------+ +----------+
 Photo 1       Photo 2
 v Uploaded    Uploading photo 2...
 [Remove photo] [====----] 40%  [Cancel]
 [ Send ]
```

### State tables

One rule fixes the contradiction of #479 code-gate F8: a control is either absent in a state or enabled; it is disabled only by the frame's `disabled` (D: a `PUT` is running, the stored answers could not be read, or the item is locked), and the two pickers also at the limit and over it (a reason shown as a visible line). Nothing is disabled because an upload runs. "Cancel" is the only control that stays enabled under D.

**Per photo** (n = its position, 1-based; every state takes one slot of the counter):

| # | Photo state | Tile shows | Remove photo | Cancel | Try again | Part of the value |
|---|---|---|---|---|---|---|
| P1 | preparing (also waiting for its turn) | placeholder frame (`tImage`), "Photo n", "Preparing photo n…", bar at 0 % | absent | enabled (also under D) | absent | `{pending: true}` |
| P2 | uploading | thumbnail of the prepared blob, "Uploading photo n…", bar and % | absent | enabled (also under D) | absent | `{pending: true}` |
| P3 | uploaded (a stored photo too) | thumbnail, `check` icon and "Uploaded" (muted) | enabled (D: disabled) | absent | absent | counts toward `{mediaIds}` |
| P4 | failed, retryable (network, other status) | thumbnail (the placeholder if preparation failed), `FieldError` | enabled (D: disabled) | absent | enabled (D: disabled) | `{pending: true}` |
| P5 | failed, final (unsupported, GIF, undecodable, 413, 409, 415, a 400 at `mediaIds[i]`) | placeholder or thumbnail, `FieldError` | enabled (D: disabled) | absent | absent | `{pending: true}` |
| P6 | stored image failed to load | placeholder and the muted note "This photo could not be shown." | enabled (D: disabled) | absent | absent | unchanged (counts as uploaded) |

**Per list** (n = tiles, max = `maxPhotos`):

| # | List state | Take a photo | Choose from device | Frame "Send" | Value reported on every list change, never at mount | Focus |
|---|---|---|---|---|---|---|
| L1 | empty (n = 0, no stored answer) | enabled | enabled, takes up to max | enabled; press: `REQUIRED`, mark on "Take a photo" | nothing at mount (the frame's value stays `undefined`) | none |
| L2 | partial, all uploaded (0 < n < max) | enabled | enabled, up to max - n | enabled | `{mediaIds}` in shown order | none |
| L3 | partial with a P1, P2, P4 or P5 tile | enabled | enabled | enabled; press: `NOT_ATTACHED`; mark on the first failed tile's "Try again" (its "Remove photo" when final), else the first busy tile's "Cancel" | `{pending: true}` | none |
| L4 | full (n = max) | natively disabled, `aria-describedby` the limit line | natively disabled, the same | as L2 or L3 by the tiles | as L2 or L3 | the counter line after the pick that filled it |
| L5 | D (a `PUT` runs, held, or locked) | disabled | disabled | the frame's busy "Send" | unchanged | none |
| L6 | sent | as L2 to L4 (the View cannot know a send happened; the frame shows the result) | | | unchanged | the frame returns focus to "Send" |
| L7 | n > max (the teacher lowered the limit, D20) | disabled | disabled | enabled; press: `TOO_MANY`; mark on the first tile's "Remove photo"; the over-limit note shows from mount | `{mediaIds}` unchanged | none |
| L8 | after "Answer again" (the frame remounts the View) | enabled | enabled | enabled | empty list, value `undefined` | the frame's rules |
| L9 | no usable `maxPhotos` (reading 2) | natively disabled | natively disabled | enabled; press: `REQUIRED`, no control can be marked, so the frame shows its generic banner (web-student-content R4-S17) | none | none |

`onAnswer(value)`: `null` for an empty list (after removing the last tile; `check` gives `REQUIRED`), `{pending: true}` while any tile is not P3 or P6, `{mediaIds}` when every tile is P3 or P6. A `rejected` tile (P5 after `errors[i]` `INVALID_FORMAT`) leaves the state when it is removed.

**Scenario check (done before commit).** Every scenario of `web-item-photo-answer` was walked against these tables, state by state: R2-S1 L1; R2-S2 pick adds P1; R2-S3 L4 and the pickers disabled by the limit (so R2-S6 says no tile control is disabled otherwise and names the pickers' two reasons); R2-S4 P5 with Remove only; R2-S5 P3 Remove enabled; R2-S6 P1 to P6 with D off and on; R2-S7 stored P3 tiles, L7 and P6; R2-S8 P1 waiting skipped by "Cancel", never by "Remove photo" (absent in P1); R2-S9 L5 with P2 Cancel enabled, P3 and P4 buttons disabled; R2-S14 L9 and two independent items; R2-S10 Cancel on P1 and P2, Remove on P3; R2-S11 the focus table below; R3-S3 "Cancel" on an uploading and a preparing tile (the first prepares one at a time, so the preparing tile is the second); R3-S4 P4 (network, 500) with "Try again" and P5 (413, 409, 415) without; R3-S5 "Try again" on P4 while another tile is P2; R3-S6 L1, L3 with the first failed tile marked (P4's "Try again" or P5's "Remove photo", enabled in both) or the first busy tile's "Cancel", L7; R3-S9 P5 after a 400, Remove marked and enabled; R4-S5 L7. No scenario uses a control that the table lists as absent or disabled in that state.

### Focus after each action

Never `<body>` (design-code "Accessibility": "When the pressed control disappears, focus moves to a named target"):

| Action | Focus goes to |
|---|---|
| pick (Take or Choose), list not full | stays on the picker button that opened it (the browser returns it); nothing moves when the native dialog is cancelled |
| the pick that fills the last slot (the pickers become disabled) | the counter line "Photos: n of max" (`tabindex="-1"`) |
| "Remove photo n" | the counter line (not the next tile's button, so a double Enter cannot remove two photos) |
| "Cancel" on a busy tile (the tile disappears) | the counter line |
| "Try again" on tile n | that tile's "Cancel" (the retry button is replaced); when the retry ends and focus is still on it or on `<body>`: success to that tile's "Remove photo", failure to that tile's "Try again" (a final failure, its "Remove photo"); focus elsewhere is left alone (as `MediaUpload` does) |
| an upload ends by itself | nothing moves |
| "Send" with `REQUIRED`, `NOT_ATTACHED` or `TOO_MANY` | the frame focuses the first `[aria-invalid="true"]`, the control named in the list table (a keyboard press shows the focus ring) |
| "Send" succeeds | the frame's rule (to "Send", or the control that had focus) |

### Other screens

**Editor** default, errors (a field's own `FieldError`, the footer banner only for a path no field shows, focus on the topmost marked control), saving as every editor. **Preview**: the prompt and the disabled "Take or choose a photo"; empty prompt: the muted `items.editor.preview.empty` line. **Result**: the frame's `ResultLine` "Waiting for the teacher" (neutral, `clock`) then the group "Sent photos" with the thumbnail links; on the teacher's page the same under the item heading. **Loading**: the per-tile progress is the only loading; stored thumbnails load lazily. **Over limit**: the frame's "The teacher changed this item after your answer." (no `AnswerResult`), the View's neutral note, disabled pickers.

### Copy (i18n keys and text)

Keys under `items.photoAnswer` unless noted, every message ending with a full stop; `{{x, number}}` as in free-text; `␣` is U+00A0 in the Russian texts. Neutral tone (issue #102). The Russian was reviewed against design-code "Copy and languages" (formal «вы», imperatives for messages, infinitives for buttons, «Отмена» the noun exception, ё, U+00A0 before «символов», «фото» indeclinable).

| Key | en | ru |
|---|---|---|
| promptLabel | Task | Задание |
| maxPhotosLabel | Number of photos | Количество фотографий |
| maxPhotosHint | The most photos a student can send, from {{min, number}} to {{max, number}}. | Наибольшее число фотографий, которое ученик может отправить, от {{min, number}} до {{max, number}}. |
| errors.prompt.REQUIRED / TOO_LONG | Enter the task. / The task is longer than {{max, number}} characters. Shorten it. | Введите задание. / Задание длиннее {{max, number}}␣символов. Сократите его. |
| errors.maxPhotos.REQUIRED | Choose the number of photos. | Выберите количество фотографий. |
| errors.maxPhotos.INVALID_FORMAT (also INVALID_TYPE) | Choose a number of photos from {{min, number}} to {{max, number}}. | Выберите количество фотографий от {{min, number}} до {{max, number}}. |
| `items.placeholder.photo-answer` | Describe what students should photograph. | Опишите, что ученикам нужно сфотографировать. |
| view.previewButton | Take or choose a photo | Сделать или выбрать фото |
| view.take / choose | Take a photo / Choose from device | Сделать фото / Выбрать с устройства |
| view.count | Photos: {{n, number}} of {{max, number}} | Фотографий: {{n, number}} из {{max, number}} |
| view.limitReached | You added the most photos this item allows. Remove one to add another. | Вы добавили максимум фотографий для этого задания. Удалите одну, чтобы добавить другую. |
| view.extra (plural on count) | Only {{count}} more photo fits. The other files were not added. / Only {{count}} more photos fit. The other files were not added. | Можно добавить ещё {{count}}␣фото. Остальные файлы не добавлены. |
| view.overLimit (plural on count, the number to remove) | The teacher lowered the number of photos. Remove {{count}} photo to send again. / ... Remove {{count}} photos to send again. | Учитель уменьшил количество фотографий. Удалите {{count}}␣фото, чтобы отправить снова. |
| tile.name | Photo {{n}} | Фото {{n}} |
| tile.preparing / uploading | Preparing photo {{n}}… / Uploading photo {{n}}… | Подготовка фото {{n}}… / Загрузка фото {{n}}… |
| tile.progress (the bar's name) | Upload progress: photo {{n}} | Ход загрузки: фото {{n}} |
| tile.uploaded | Uploaded | Загружено |
| tile.remove (visible) / removeNamed (the name) | Remove photo / Remove photo {{n}} of {{total}} | Удалить фото / Удалить фото {{n}} из {{total}} |
| visible Cancel / tile.cancelNamed | `media.upload.cancel` "Cancel" / Cancel: photo {{n}} | «Отмена» / Отмена: фото {{n}} |
| visible Try again / tile.retryNamed | `ui.tryAgain` / Try again: photo {{n}} | «Повторить попытку» / Повторить попытку: фото {{n}} |
| errors.unsupported (undecodable, GIF, 415) | This file cannot be read as a photo. Remove it and choose a JPEG, PNG or WebP file. | Файл не удалось прочитать как фотографию. Удалите его и выберите файл JPEG, PNG или WebP. |
| errors.tooLarge (413; no limit: tooLargeNoLimit) | This photo is larger than {{limit}}. Remove it and choose a smaller one. / This photo is too large. Remove it and choose a smaller one. | Фотография больше {{limit}}. Удалите её и выберите меньшую. / Фотография слишком большая. Удалите её и выберите меньшую. |
| errors.quota (409) | There is no space left for your answer files. Tell your teacher. | Для файлов ответов не осталось места. Сообщите учителю. |
| errors.network / generic | The connection was lost. The photo was not uploaded. Press “{{retry}}”. / The photo could not be uploaded. Press “{{retry}}”. | Соединение потеряно. Фото не загружено. Нажмите «{{retry}}». / Не удалось загрузить фото. Нажмите «{{retry}}». |
| errors.invalid (400 at `mediaIds[i]`) | This photo is no longer valid. Remove it and add it again. | Это фото больше не подходит. Удалите его и добавьте снова. |
| errors.loadFailed (a stored image) | This photo could not be shown. | Не удалось показать это фото. |
| answerErrors.REQUIRED | Add at least one photo, then send. | Добавьте хотя бы одну фотографию и отправьте ответ. |
| answerErrors.BUSY (`NOT_ATTACHED`, none failed) | Wait until every photo is uploaded, then send. | Дождитесь загрузки всех фотографий и отправьте ответ. |
| answerErrors.FAILED (`NOT_ATTACHED`, some failed) | Some photos were not uploaded. Try again or remove them, then send. | Не все фотографии загружены. Повторите попытку или удалите их и отправьте ответ. |
| announce.added (plural) / limit | {{count}} photo added. / {{count}} photos added. / Photo limit reached. | Добавлено фото: {{count}}. / Достигнут лимит фотографий. |
| announce.removed / allUploaded / failed | Photo removed. {{n}} of {{max}} photos. / All photos are uploaded. / Photo {{n}} was not uploaded. | Фото удалено. Фотографий: {{n}} из {{max}}. / Все фотографии загружены. / Фото {{n}} не загружено. |
| result.label | Sent photos | Отправленные фотографии |
| result.open (the link's name; the visible caption is tile.name) | Photo {{n}} of {{total}}: open full size (opens in a new tab) | Фото {{n}} из {{total}}: открыть в полном размере (откроется в␣новой вкладке) |

The limit in `errors.tooLarge` goes through the size formatter that `media.upload.errorTooLarge` uses. A 404 on an upload and any other status use `errors.generic`. The Russian plural keys have `one`, `few`, `many`, `other`. Reused with no change: `items.types.photoAnswer.*`, `items.groups.recorded`, `ui.tryAgain`, `media.upload.cancel`, `studentLesson.result.unchecked`, `items.editor.preview.empty`, `fieldErrors.*`.

### A11y (focus order, keyboard, aria-*)

- **Editor Tab order:** Title, Task, "Number of photos", "Save", "Discard". Errors: `aria-invalid` and `aria-describedby` through the `TextArea` and `Select` props; focus on the topmost marked control; no `role="alert"` in the Editor.
- **View Tab order:** "Take a photo", "Choose from device", then each tile in order ("Cancel"; or "Try again" then "Remove photo"; or "Remove photo"), then the frame's "Send". The two file inputs are hidden and are not tab stops; the counter line is `tabindex="-1"` (a script target). The grid is a `<ul>` named by the counter (`aria-labelledby`), one `<li>` per tile, the image `alt=""` because the visible "Photo n" names it (WCAG 1.1.1, adjacent text).
- **Names:** the visible text starts every accessible name (2.5.3): "Remove photo" is "Remove photo 2 of 3", "Cancel" is "Cancel: photo 2", "Try again" is "Try again: photo 2". The bar is a native `<progress>` with `aria-label` "Upload progress: photo n"; the percent text is `aria-hidden`.
- **Live regions:** one always-rendered `LiveStatus` (hidden, polite, set to the empty string and written in a later task, as #479), carrying the announcements of the copy table: photos added (and limit reached), all uploaded (only on the busy to settled transition, never at mount), each failure, removal; per-percent progress is never announced. The extra-files note is its own pre-mounted neutral `StatusMessage`. The tile `FieldError`s and the limit line have no role; no `aria-live` on tiles.
- **Disabled pickers** carry `aria-describedby` to the visible limit line; focus never rests on them (focus table).
- **`AnswerResult`:** `role="group"` named by the visible "Sent photos"; `<ul>` of `<li><a href="/api/media/{id}" target="_blank" rel="noopener noreferrer">`, thumbnail `alt=""`, visible caption "Photo n", the link's `aria-label` from `result.open`; the global focus ring (not clipped).
- WCAG in play: 1.1.1, 1.4.10 (reflow at 320 px), 2.1.1, 2.4.3, 2.4.11, 2.5.3, 2.5.8, 3.3.1, 3.3.3, 4.1.2, 4.1.3.

### Components and tokens

Reused: `TextArea`, `Select`, `FieldError`, `Content`, `Button`, `ButtonRow`, `StatusMessage`, `ProgressBar`, `LiveStatus`, the frame's `ResultLine`, the `tPhotoAnswer` and `tImage` icons. New: local CSS modules and the local `Thumb`, `PhotoTile` and `PhotoViewer` components. **No new token**; the CSS uses `--space-block`, `--space-group`, `--space-inline`, `--space-adjacent`, `--space-button-gap`, `--thumbnail-width`, `--answer-width`, `--reading-width`, `--control-height`, `--color-surface-sunken`, `--color-divider`, `--color-text`, `--color-text-muted`, `--color-danger-text` (via `FieldError`), `--radius`, `--border-width`, `--text-base`, `--text-small`, `--weight-strong`, `--icon-size-placeholder`, `--icon-size-small`, `--progress-height` (via `ProgressBar`), `--opacity-disabled`, `--focus-offset`. No `Panel` and no `Dialog`; no animation is added (the bar is determinate and static at 0 % while preparing), so no duration token. The pickers and tile buttons keep their own width (web-client R27-S9 keeps `fullWidth` for the lone submit of three pages).

### Visual plan per screen and state

Hierarchy everywhere: primary is the frame's "Send" once every photo is uploaded; secondary the thumbnails and the counter; tertiary the status words, hints and notes.

- **Editor, default.** Primary: the Task area; secondary: the select; tertiary: the hint. Order Title, Task, Number of photos, footer; `--space-block` apart; the select `--answer-width` wide. One column at 360.
- **Editor, errors.** The field's `FieldError` (alert icon, `--text-small`, `--color-danger-text`, strong border), focus on the topmost marked control; the select's error only for a stale payload or a stubbed 400; the footer banner only for a path no field shows.
- **Preview box.** Sunken box in `--text-reading`: the prompt (`Content`) and the natively disabled "Take or choose a photo" (own width, `--opacity-disabled`), `--space-group` apart. Empty prompt: the muted line.
- **Student, empty (L1).** The column: item title, prompt, the `ButtonRow` ("Take a photo", "Choose from device", both secondary, `--space-button-gap`, wraps at 360), the counter "Photos: 0 of 3" (muted base, `tabular-nums`), then the frame's "Send" (primary) `--space-block` below. No empty-state illustration.
- **Student, partial with a mix (L3).** Under the counter (`--space-inline`) the grid: tiles `--space-group` apart, each a 4:3 frame (sunken, divider edge, `--radius`, `object-fit: contain`) over "Photo n" (600 base) over one status line (`--text-small`: "Uploaded" with `check`, or text and percent) and the tile's buttons. An uploading tile: the bar, the percent and a quiet "Cancel" in one wrapping row. 360: exactly two per row.
- **Student, full (L4).** Both pickers disabled (`--opacity-disabled`), the limit line (muted base) under the counter; "Remove photo" stays enabled on every uploaded tile. The limit line replaces nothing, so nothing jumps.
- **Tile errors.** Under the status line the `FieldError`, then "Try again" (secondary) and "Remove photo" (secondary) in a wrapping row at their own width. The tile grows downward; row heights are independent (`align-items: start`).
- **Student, sending, sent and locked (L5, L6).** Under D the pickers and tile buttons dim natively and the thumbnails stay at full opacity. After a send the frame adds the `ResultLine` "Waiting for the teacher" (neutral, `clock`) and `AnswerResult` "Sent photos", then "Answer again" (muted), beside the View's own list.
- **Student, over the limit (L7).** The frame's neutral "The teacher changed this item after your answer." (no `AnswerResult`), the View's neutral note, disabled pickers, "Remove photo" enabled; a "Send" press shows the `FieldError` under the grid and marks and focuses the first "Remove photo".
- **`AnswerResult` (student reload, teacher results page).** The label "Sent photos" (600 base) over the same grid of thumbnails, each a link with its caption "Photo n" (`--text-small` muted) under the frame; link text colour is the caption's, the focus ring the global one; no box around the group and no status words. Widths follow the container (`auto-fill`). A failed image keeps the placeholder; the link still opens.

### Live-check items

For the PR "Live check" block (agents cannot do them; never proofs). Each names the route and the account.

- **LC1 Phone camera.** `/student/courses/<c>/lessons/<l>`, student, `en`, iPhone Safari and Android Chrome: "Take a photo" opens the rear camera, take a photo, the tile appears and uploads, "Send", reload. Reason: `capture` and the camera prompt cannot be faked.
- **LC2 iPhone HEIC.** The same route, iPhone Safari and Chrome on iOS: a HEIC from the library and a camera shot through "Choose from device": does a JPEG arrive or the unsupported tile? Also a desktop HEIC (expected unsupported). Reason: browser conversion differs by `accept`.
- **LC3 Camera permission.** The same route, Chrome and Safari on a phone: deny and allow the camera in the system prompt; what the page shows after a denied prompt (no `change` event). Reason: a native prompt.
- **LC4 Android picker, multi-select.** Android Chrome, Google Photos and Files: choose 4 photos with 2 free slots: the note "Only 2 more photos fit.", the first two added in the picked order. Reason: the order and count the picker returns.
- **LC5 Desktop "Take a photo".** Chrome, Firefox and Safari on a laptop with a webcam: what the button opens (the file chooser or the camera) and whether the label misleads (D17). Reason: inferred.
- **LC6 360 px, `en` and `ru`, every tile state.** The student route at 360 CSS px (and a 320 px zoom check): two tiles per row, no horizontal scroll, «Повторить попытку» and «Удалить фото» wrap inside a tile, the pickers wrap. Reason: no phone shots.
- **LC7 Screen reader.** The student route, VoiceOver on iPhone and NVDA: the announcements on add, all uploaded, failure and removal; focus after "Remove photo" and at the limit goes to the counter, never `<body>`; the tile names include the position. Reason: AT output.
- **LC8 Real photos.** The student route, a mid-range phone, five 12 MP photos: preparation time, memory, tile order; cancel mid-upload on a slow connection; switch the network off during an upload and press "Try again". Reason: performance and a real network.
- **LC9 Orientation.** The student route and the teacher's results page `/teacher/courses/<c>/students/<s>/lessons/<l>` (teacher, `ru`): a portrait phone photo is upright in the tile and in the full-size tab (Exif is stripped). Reason: `prepareImage` in real browsers.
- **LC10 Full size and five photos.** The teacher's results page, `ru`, 5 photos: the link opens the image in a new tab on a desktop and on a phone (pinch zoom), and the page loads the thumbnails lazily without a stall. Reason: a real media read, `Content-Disposition: inline`.
- **LC11 Content extremes.** The teacher's lesson page `/teacher/courses/<c>/lessons/<l>` (teacher, `ru`) to enter, then the student route at 360 px: a prompt of 20000 Cyrillic characters in the editor, the preview and the student View: wrapping and scroll. Reason: content extremes.
- **LC12 Safari WebP.** Safari on a desktop and on an iPhone: a photographic WebP (re-encoded as PNG by `prepareImage`) near 10 MB shows the 413 tile text. Reason: the follow-up #1044; a real file is needed.
- **LC13 Concurrent edit.** The student route plus a second tab as the teacher: the teacher lowers `maxPhotos` after the answer; the student reloads: the over-limit note and the Send check. Reason: two sessions.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `project-rules.md#Base rules`: "All colours, fonts, sizes, spacing, radii and shadows are tokens ... CSS has no raw colours and no raw px or rem lengths ... `.ts` and `.tsx` files have no inline styles; pages in `frontend/src/pages/` import no CSS and set no `className`." "Buttons never touch fields, cards or each other."
- `project-rules.md#Resolved conflicts`: C3 "Reuse an existing token first"; C6 "Reduced motion removes non-essential motion but keeps state feedback"; C7 "Native elements first ... Never add key handlers to a `<button>`"; C9/C18 "The touch target floor is 24 CSS px", controls use `--control-height`; C10 "a message says what happened and how to fix it"; C11 ru quotes «»; C14 "Empty states are text plus a `src/ui/` action. No image assets."; C16 "Icon sets are not added ... No emoji as icons."
- `design-code.md#Direction`: "One accent ... never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill ... one primary per group. Secondary: surface fill, control border. Quiet: transparent ..."; "Form buttons, primary buttons, dialog footer buttons ... keep their text"; "A delete that acts at once is never muted."; "Do not append arrows to button text."
- `design-code.md#States`: Focus "`--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`"; Disabled "`--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute"; Loading "the button is disabled, its label becomes the progressive form"; Error "an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`"; "Hover is applied only under `@media (hover: hover)`."
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." `#Components/Fields`: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." `#Components/Builder`: "How students see it", a `--color-surface-sunken` box in `--text-reading`; "Save", "Discard" and a status note.
- `design-code.md#Components/Lesson and homework (student)`: text column `--reading-width`; "an image keeps its own aspect ratio up to the text column width and is never upscaled, with the 4:3 frame (a muted placeholder with a `--icon-size-placeholder` icon) only until it has loaded"; "Result lines are icon + word ... waiting for the teacher (neutral)".
- `design-code.md#Space and shape`: "A box is a surface fill plus a divider; a card is not wrapped around everything"; "Shadow only on overlays"; "Parents lay children out with `gap`"; "Transitions: background-color, border-color, color and opacity only, `--duration-fast`."
- `design-code.md#Type` and `#Layout and screens`: "Never below `--text-small`"; "numbers in columns and counters use `font-variant-numeric: tabular-nums`"; "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never `<body>`"; "After a form request ends ... focus returns to the control that had it when the request started"; "Icons that carry no information are `aria-hidden`".
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; ru: «вы» in lower case, action buttons infinitives, messages imperatives, ё always, "a non-breaking space (U+00A0) between a number and its unit", "Labels are not shortened to fit: a long Russian label wraps (a button pair may sit on two lines at 360 px)".
- `checklist.md`: "Async updates ... need `aria-live="polite"`"; "Images need `alt` (or `alt=""` if decorative)"; "Destructive actions need a confirmation in a native `<dialog>` ... or an undo window" (D11 departs, stated); "Below-fold images: `loading="lazy"`"; "Honor `prefers-reduced-motion`".
- `refactoring-ui-patterns.md#Dropdowns and menus`: "Prefer a native `<select>` (`src/ui/` Select) for choosing one value." `#Form design/Input sizing`: "short values ... narrower"; `#Interaction states`: "Loading: ... keep the layout size; announce the result through a `role="status"` message".
- `accessibility.md#Live regions (4.1.3)` and `accessibility-patterns.md#Live regions and notifications`: "Use live regions to announce dynamic content changes ... without moving focus"; "Clear the container before writing to ensure the same message triggers a new announcement."
- `accessibility-wcag22.md`: 1.1.1, 1.4.10 Reflow (320 px), 2.4.3, 2.4.11, 2.5.3 Label in Name, 2.5.8 Target Size (24 px), 3.3.1, 3.3.3, 4.1.2, 4.1.3.
- `critique-rubric.md`: "One thing at a time"; Nielsen 5 "constraints that prevent invalid input"; Nielsen 9 "the error shown next to its source"; the personas Sam (screen reader), Casey (phone, interrupted) and Riley ("What happens with 0 items ... Do errors recover?").
- `visual-criteria.md` 6: "Do empty, loading and error states keep the layout steady, with no jumps?"; `visual-layout.md`: "Does DOM and focus order still agree with the visual order?"

### Shot list

All 1280x800, desktop only, `en`, into `frontend/screenshots/ui-item-photo-answer/`, by `.agents/zshots.md`; no "before" shots (a new type). The phone, `ru` and real devices are the phone assertions and the live-check items. Every state is reached by feeding fixture PNG and JPEG files to the file inputs (`setInputFiles`), never a camera.

Full screens (5):
1. `editor-default.png`: the teacher's lesson page, a new Photo answer item, editor and preview (R1). Real backend.
2. `student-empty.png`: the student lesson, empty list, the two pickers, "Photos: 0 of 3", "Send" (R2). Real backend.
3. `student-full.png`: three uploaded tiles, the pickers disabled with the limit line (R2, R3). Real backend and real uploads.
4. `student-sent.png`: after "Send": "Waiting for the teacher", "Sent photos", "Answer again", beside the View's own list (R3, R4). Real backend.
5. `teacher-results.png`: the teacher's results page with the photos under the item heading (R4). Real backend.

Element crops (a state of a changed component each, with the reason the full screens do not show it):
6. `editor-errors.png`: the Task blank, the client check (the select's message is unreachable through a select and is a unit test, not shot and not faked); 7. `preview-box.png`: the disabled "Take or choose a photo"; 8. `preview-empty.png`: the empty line.
9. `tile-preparing.png` (the 0 % preparing tile) and 10. `tile-uploading.png` (a bar at a middle value, a held request by `e2e/hold.ts` and a patched XHR as #479's 40 % shot).
11. `tile-error-network.png`: "Try again" and "Remove photo" (a route that aborts the `POST`); 12. `tile-error-413.png` and 13. `tile-error-409.png` (stubbed answers); 14. `tile-error-unsupported.png`: a text file named `.jpg` (real, no stub); 15. `tile-rejected.png`: a stubbed 400 at `mediaIds[1]` with the marked, focused "Remove photo".
16. `send-empty.png`: "Send" pressed with an empty list by keyboard, the `FieldError` under the grid and "Take a photo" marked with its focus ring visible (visual F5 of #479); 17. `send-busy.png`: "Send" pressed while a tile uploads, the busy tile's "Cancel" marked; 18. `send-failed.png`: "Send" pressed with a failed tile, its "Try again" marked.
19. `extra-files.png`: four files with two free slots, the neutral note (real backend); 20. `over-limit.png`: after the teacher lowered `maxPhotos` below the stored count: the frame's changed note, the over-limit note, the pickers disabled (real backend: send 3, `PATCH` the item to 2); 21. `stored-load-failed.png`: a stored tile whose image fails (a stubbed `GET`), the placeholder and the muted note.
22. `picker-open.png`: the picker with "Photo answer" as the last entry (19 entries).

Not shot, with the reason: `ru` and 360 px (the phone assertions, LC6); the editor's saving state (as every editor); the lesson preview page (the same View as shot 7); the real camera, HEIC and permission prompts (live check).

## Risks / Trade-offs

- **Duplicate thumbnails after a reload or a send.** The View's list (filled from the stored answer) and the frame's "Sent photos" show the same photos. A student who removes a stored photo and does not press "Send" may believe it is gone. Accepted (D14); the fix is a "sent" signal from the frame, a frame change.
- **Memory on a phone.** Five 12 MP decodes; mitigated by the queue (D21), checked in LC8.
- **A heavy results page.** Up to five full-size photos per answer on the teacher's page (#138, #481); `loading="lazy"` and no server thumbnail; watch in LC10.
- **Exif orientation** after `prepareImage` in real browsers (LC9); **Safari WebP** can pass 10 MB after the PNG re-encode (D4, #1044, LC12).
- **Orphan files** use quota until the cleanup (D22).
- **Russian at 160 px.** «Повторить попытку» and «Удалить фото» in one tile wrap onto several lines (allowed by design-code; LC6).
- **PR conflicts.** The picker lists, counts and i18n keys are shared; the merge rule of tasks.md covers it.
