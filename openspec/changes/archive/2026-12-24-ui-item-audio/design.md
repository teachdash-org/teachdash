# Design: audio item

## Context

The registry (`items/registry.ts`, 16 entries ending `label-pictures`, `image`), the draft flow (web-content-items R15 to R17), `onBusy` and `registerCheck` (R7), `ui/MediaUpload` (web-media, `kind="audio"`: MP3 or M4A, up to 30 MB, no paste), `ui/LessonItemView.tsx`, `ui/Content.tsx` and the catalogue row `audio` (group "Material" after `image`, icon `tAudio`, names and description in `en.json` and `ru.json`) exist. The backend stores `{mediaId, script?, scriptHidden?}` and gives a student `{url: "/api/media/<mediaId>", script?}` with no `script` key when hidden (item-audio R1); `GET /api/media/{id}` answers the owner, an entitled student, a share previewer and an admin with `Range`, `If-Range`, `ETag`, `Accept-Ranges: bytes` and `Content-Disposition: inline`; Caddy's CSP has `media-src 'self' blob:`. Closest model: `items/image/` (`MediaUpload` in a focus-wrapper group, Replace and Keep, the 400 mapping, `project`, `outlineText`). No `<audio>`, `<details>` or switch exists in `frontend/src` yet. See proposal.md "Why".

## Goals / Non-Goals

Goals: the seventeenth entry with its Editor and View as the specs say. Non-goals: proposal.md "Out of scope"; any change of `ui/MediaUpload.tsx`, of `web-media`, of tokens, of `ItemForm`, of `Content`, of `.agents/design/`.

## Decisions to check

The engineer reads these first: **D1** the native player only, no own failure message or retry (departs from Image); **D2** no hint about the single line breaks of `Content`; **D6** the issue's "switch" is a native checkbox (no switch component or token exists; undo: a switch component in a later change); **D8** no audio length in the outline row, which departs from `.agents/design/design-code.md:364` ("metadata on the right (an audio length)"; design-code wins on a conflict): no duration exists in `UploadedMedia` or the payload, probing metadata per row costs a media request per row, it is the option easiest to undo, no `.agents/design/` edit; undo: a later change adds a duration and shows it. **D18** a non-audio file is sent as the browser gives it and the server's 415 shows "Use MP3 or M4A" (`web-media` and `MediaUpload` check the type in the browser only for images; undo: a client-side audio type check in a later change). Everything else is routine (proposal.md "Clarifications"). No token, radius, shadow or dependency is added.

## Decisions

1. **Files**, all new under `frontend/src/items/audio/`: `entry.tsx`, `Editor.tsx`, `View.tsx`, `messages.ts` (the check and the 400 mapping), `project.ts` (`project`, `outlineText`, `mediaUrl`), `limits.ts` (20000), `*.module.css`. `mediaUrl` may be shared with `items/image/project.ts` (no behaviour change) or copied. There is no `AudioPlayer` frame component: the native player has a fixed height, so nothing is reserved.
2. **The entry.** Code, names and icon from the catalogue (`catalogueRowOf('audio')`), `initialPayload: () => null`, `draftPayload: () => ({})` (a new object each call, no `mediaId`), no `draftFocus` (D3), no `answerBody`, `check` or `AnswerResult`; appended last in `ITEM_TYPES` after `imageEntry` (seventeenth, index 16). The picker takes its order from the catalogue: Material shows Theory, Image, Audio, Video, Link, Embed; "Picture labels" stays the last picker entry.
3. **Payload the Editor emits (D16).** `{mediaId, script?, scriptHidden?}`: `script` as typed and never trimmed, left out when `isBlank` (items/isBlank.ts, Java whitespace); `scriptHidden` only as `true`; `mediaId` is the state's id, absent in a draft with no file. The fields take the payload's values again only when they differ from what they would send (Discard, "Load saved version"). The Editor is keyed by the pane's `resets` counter, so every confirmed Discard remounts it and aborts a running upload.
4. **Upload, replace, busy (D4).** With no `mediaId` the Editor shows `MediaUpload` (`kind="audio"`, `endpoint="teacher"`, no `pageWidePaste`, group name `media.upload.labelAudio`); with one it shows the player and the quiet "Replace audio", which swaps in the control and "Keep the current audio". `onBusyChange` of the control calls `onBusy` and only it: never from a mount effect (Image decision 5, #667 F4). A success swaps `mediaId`, closes the control, announces "Audio uploaded." in a polite hidden status (changed text each time) and moves focus to "Replace audio" only when focus was in the control or on `<body>`. "Keep the current audio" aborts a running upload and moves focus to "Replace audio". A canceled or failed replacement leaves the stored id, so Save sends it (proposal reading 1). The old file is never touched. The `<audio>` has `key={mediaId}`, so a new id mounts a new element and the old one is detached.
5. **The check and the messages.** `registerCheck` returns `{"payload.mediaId": ["REQUIRED"]}` when no `mediaId`; nothing else is checked on the client (the length is the server's). `messages.ts` maps both the check and a 400, per path and code:

   | Path | Code | Shown |
   |---|---|---|
   | `payload.mediaId` | `REQUIRED` | "Upload an audio file." (own) |
   | `payload.mediaId` | `INVALID_FORMAT` (unknown, foreign, image file, missing stored file, non-canonical) | "Upload the audio again." (own) |
   | `payload.mediaId` | `INVALID_TYPE` | shared `fieldErrors.INVALID_TYPE` |
   | `payload.script` | `TOO_LONG` | "The script is longer than {{max}} characters. Shorten it." (own, `Intl.NumberFormat`) |
   | `payload.script` | `REQUIRED` (a blank script; the client never sends one) | shared `fieldErrors.REQUIRED` |
   | `payload.script` | `INVALID_TYPE` | shared |
   | `payload.scriptHidden` | `INVALID_TYPE` | shared, under the checkbox |
   | `payload` | `UNKNOWN_FIELD`, `INVALID_FORMAT` (NUL or lone surrogate) | no field: the footer banner (web-content-items R7-S13) |

   Every other code shows `fieldErrors.<code>` where the bundle has one; a path or code the Editor cannot place marks nothing, so the shared count rule adds the banner. The upload area is a `role="group"`, `tabindex="-1"` wrapper named by `media.upload.labelAudio`, with `aria-invalid` and `aria-describedby` for its `FieldErrors` line, around the control or "Replace audio"; the shared error focus (`EditorPane`) lands on it as the first marked control. Its message leaves when a new file arrives (proposal reading 2); script and checkbox messages stay until the next Save.
6. **`project` and `outlineText` (D8, D11).** `project(payload)` = `{url: mediaUrl(mediaId), script?}`: the url only for a canonical lowercase UUID; `script` only when it is a non-blank string and `scriptHidden !== true`; `{}` otherwise; total over `null` and unknown shapes, never throwing. `outlineText` = the first non-blank line of the script as written (blank by `isBlank`, cut of that whitespace set at both ends, never by JS `trim()`, no Markdown stripping), else `""` (the row shows the type name alone; a text "Audio" would read "Audio Audio"). The teacher's row also shows the line of a hidden script.
7. **The View (D1, D5, D7).** A `<div>` column (flex, `gap: var(--space-inline)`, `min-inline-size: 0`): one `<audio controls preload="metadata" src="/api/media/<id>" aria-label=<items.types.audio.full>>` with `inline-size: 100%`, `display: block`, no border, radius or colour; then, only when `content.script` is a non-empty string, `<details>` with `<summary>` "Show transcript" and `Content` (content `lang`) inside. The marker is the browser's native one; the summary text does not change when it opens; no `aria-expanded`, `aria-controls`, key handler or URL state (native elements first). No `autoplay`, `loop`, `controlsList`, error listener, retry or custom control. With no usable `url` the View shows the muted line `items.audio.previewEmpty`. The same View runs over the backend projection `{url, script?}` (the share preview of #378).
8. **UI language and content language.** The View sets the content `lang` on the script (`Content`) and the UI language on the summary, the `aria-label` and the muted line; the preview box root carries the course's `lang`, as in Image.
9. **The student page** mounts the bare View on server content, as every answerless entry does; nothing is added there. The lesson preview page and "How students see it" go through the same `LessonItemView` and `ItemPreview`.
10. **Tests (D13).** Vitest for `project`, `outlineText`, the entry, the Editor, `messages.ts` and the View (jsdom plays no media: tests read attributes and the `<details>` state). Playwright `frontend/e2e/itemAudio.spec.ts` against the real backend for the scenarios that name it, and with `page.route` for held and failed files. Fixtures are small generated bytes: an MP3 with an ID3 header and a buffer with `ftyp M4A ` for the M4A upload path (as `backend/.../support/MediaFixtures.java`), never a recording from outside; real decoding, playback, seeking and Safari are live checks.

No new dependency. No Flyway migration.

Undo for D1: add an `error` listener on the `<audio>` and `ErrorWithRetry` under it (a retry remounts the element by a key). Undo for D2: a hint under the script field. Undo for D7: the quiet-action chevron summary (`list-style: none`, `ChevRightIcon`, rotated 90 degrees when open, no transition).

## Existing tests this change edits

Rule: every full list of types gains "Audio" in its place (Material: Theory, Image, Audio, Video, Link, Embed) and every count of registered types goes from sixteen to seventeen; "last entry" stays "Picture labels"; picker indexes after Image shift by one; picker viewport heights are raised for the seventeenth entry with a margin for Linux fonts (the implementer measures). No assertion is dropped and no THEN weakened. The set is the one the Image change edited (`git diff f43c2403^1 f43c2403 --stat`).

- Unit: `ui/ItemPicker.test.tsx` (web-content-items R2, R7, R12), `items/registry.test.tsx` (R7), `items/testOnlySetup.test.ts` (R13-S4), `pages/ItemEditor.test.tsx` (R7-S1), `pages/LessonPage.test.tsx` (picker indexes), `ruPages.test.tsx` (R2-S19), `items/gapFill/Editor.test.tsx` and `items/gapFill/View.test.tsx` (picker button index), `items/{free-text,true-false,reorder,sort,wordBox}/registered.test.tsx` and `items/{video,link,embed,labelPictures,image}/entry.test.tsx` (the registry length and lists; `items/image/entry.test.tsx` asserts `ITEM_TYPES` length 16, the picker `all` length 16 and `material.slice(0, 3)` equal to Theory, Image, Video: they become 17 and Theory, Image, Audio; main web-item-image R1-S1 stays true as written, no delta).
- E2E: `items.spec.ts` (count 16 to 17, indexes, viewport heights), `russianFit.spec.ts` (R2-S19), `itemReorder.spec.ts` and `itemSort.spec.ts` (the Material count and the position after Image), `itemWordBox.spec.ts`, `studentSetup.ts` (if it counts or lists types).
- The list may be incomplete: the implementer runs the suites and names any other edit under the same rule. `e2e/fixtures/typeCatalogue` and `items/catalogue.test.ts` build from the catalogue and are expected unchanged.

## UI design

### Screens touched

- The teacher's lesson page: the type picker (a new entry "Audio"), the outline row, the editor pane (a new Editor) and its "How students see it" box.
- The lesson preview page and the student's lesson page: the View.

### Layout (desktop and 360 px)

The editor is the existing pane: one column, or from an editor of 50rem two columns with the sticky preview beside the form. Order inside the type's Editor: the upload area (the control, or "Replace audio" with the player under it), then "Script (optional)", then the checkbox "Hide the script from students", then the shared footer; the Title field of `ItemForm` stays above. The area, the player and the script are capped at `--content-width` and full width at 360 px; the hint wraps under "Choose file".

```
Title (optional)        [                                   ]
Audio file
  +- - - - - - - - - - - - - - - - - - - - - - - - - - +
  [Choose file]  or drop an audio file here
  MP3 or M4A, up to 30 MB.
  +- - - - - - - - - - - - - - - - - - - - - - - - - - +
  once a file exists the control is replaced by:
  [Replace audio]
  [ > ----o------------ 0:42  vol  ... ]   native player
Script (optional)      [                                   ]
[ ] Hide the script from students
                                             [Save] [Discard]
```

Student view (text column `--reading-width`):

```
Item title (h3)
[ > ----o------------ 0:42  vol  ... ]   native player, column width
v Show transcript                        native <details>
  Clerk: Good morning.                   Content, when open
```

### States per screen

- Editor: draft with no file (the control, empty script, box unticked, "Not saved yet", muted preview line); uploading (progress, "Cancel", "Choose file" disabled, Save disabled with the note "Wait for the upload to finish"); file present (player, "Replace audio"); replacing (the control, "Keep the current audio", the old player stays); upload error or canceled (the control's own message); errors at the upload area, script and checkbox; "Saved" and "Unsaved changes". A failed load of the file shows only what the browser's player shows (D1).
- View: player only (no script, hidden script); player with a closed transcript; with an open transcript; no usable file (one muted line).
- "How students see it": the same View in the sunken box; a draft shows the muted draft line; a ticked box shows the player only.
- Outline row: first script line, or the type name alone; the draft row "Not saved yet".

### Copy (i18n keys and text)

Keys under `items.audio`, every message ending with a full stop. Other codes fall back to `fieldErrors.<code>`.

| Key (`items.audio.`) | en | ru |
|---|---|---|
| `replace` | Replace audio | Заменить аудио |
| `keep` | Keep the current audio | Оставить текущее аудио |
| `uploaded` | Audio uploaded. | Аудио загружено. |
| `script` | Script (optional) | Текст записи (необязательно) |
| `hide` | Hide the script from students | Скрыть текст от учеников |
| `transcript` | Show transcript | Показать расшифровку |
| `previewEmpty` | The audio appears here once you upload it. | Аудио появится здесь после загрузки. |
| `errors.mediaId.REQUIRED` | Upload an audio file. | Загрузите аудиофайл. |
| `errors.mediaId.INVALID_FORMAT` | Upload the audio again. | Загрузите аудио ещё раз. |
| `errors.script.TOO_LONG` | The script is longer than {{max}} characters. Shorten it. | Текст записи длиннее {{max}}␣символов. Сократите его. |

`␣` stands for U+00A0 in the `ru` texts. `{{max}}` is 20000 through `Intl.NumberFormat` of the UI language ("20,000" in `en`, «20␣000» in `ru`). Reused with no change: `items.types.audio.*` (the player's `aria-label` is `items.types.audio.full`), `media.upload.*` (the control and its group name `labelAudio`: "Audio file" / «Аудиофайл»), `fieldErrors.*`, `items.editor.note.busy`, `items.draft.preview`. The word "transcript" appears only in student copy (`transcript`); the editor says "script" («текст записи»).

### A11y (focus order, keyboard, aria-*)

- Editor DOM and Tab order: Title, "Choose file" (or "Cancel" while an upload runs, or "Replace audio"), the player's native controls, "Script (optional)", the checkbox, "Save", "Discard". The upload area is a `role="group"` named by `media.upload.labelAudio`, `tabindex="-1"`, with `aria-invalid` and `aria-describedby` for its message when marked.
- Focus: a new draft keeps the Title focus (D3); "Replace audio" opens to "Choose file"; "Keep the current audio" and a success return to "Replace audio" (a success only when focus would otherwise be lost); an error puts focus on the first marked control in document order. Never `<body>`.
- Field errors: `aria-invalid` and `aria-describedby`, no `role="alert"` in the Editor; "Audio uploaded." is a polite hidden status.
- View: the `<audio>` has an accessible name (`aria-label`); `<details>` carries its own state (implicit role `group`, no ARIA added); the summary is reached by Tab and opened by Enter and Space natively; the player's keyboard use is the browser's. No autoplay, no loop (WCAG 1.4.2); a transcript is provided (WCAG 1.2).
- Content text (the script) carries the course's `lang`; UI text the UI language. Native elements only, no key handlers.

### Components and tokens

Reused: `MediaUpload`, `TextArea`, `Choice` (checkbox), `FieldErrors`, `Button`, `LiveStatus`, `Content`, the `tAudio` icon, the type icon and names from the catalogue. New: the local CSS of the View and the Editor only. **No new token**; the View uses `--space-inline`, `--space-block`, `--space-group`, `--content-width`, `--reading-width`'s column, `--text-base`, `--weight-strong`, `--color-text`, `--color-text-muted`, `--row-action-size` (summary hit area), `--focus-offset`; the upload control keeps `--progress-height`. The player is not restyled.

### Visual plan per screen and state

Hierarchy (all screens): primary is the player (it is what the teacher uploads and the student uses); secondary the script and its checkbox, or the "Show transcript" row; tertiary the hints, the formats and the library line. Tokens: all existing; none added or changed. Not planned by name: the lesson preview page (the same View as the student page) and the shared-preview route.

**Editor, new draft, no file (desktop, 360).**
- One column (two columns from an editor of 50rem, preview right as today): Title (shared), the control (group "Audio file": "Choose file", the hint "or drop an audio file here", "MP3 or M4A, up to 30 MB."), Script (textarea, 8 rows), the checkbox row, the footer ("Not saved yet", Save, Discard). Focus rests on the Title field.
- Primary "Choose file" (secondary button in the zone); script secondary; hints `--text-small`, muted. Fields `--space-block` apart. The control is capped at `--content-width`, full width at 360.
- The preview column shows `items.draft.preview`; no player or box exists.

**Editor, uploading (also replacing).**
- The control as #476: file row, bar (`--progress-height`, track `--color-divider`, fill `--color-accent`), percent, quiet "Cancel"; "Choose file" disabled; Save natively disabled with the note "Wait for the upload to finish". On replace the old player stays; nothing moves, the area grows downward.

**Editor, file present (saved item or after an upload).**
- The quiet "Replace audio" in the control's place, and under it the player (`inline-size: 100%`, at most `--content-width`, `--space-group` below the area), then Script, the checkbox, the footer; "Saved" when clean.
- Replacing: the control above the quiet "Keep the current audio" with `--space-button-gap` or more between them.

**Editor, errors (400 or `registerCheck`).**
- `mediaId`: the danger `FieldError` look (alert icon `--icon-size-small`, `--text-small`, `--color-danger-text`) in the group under the control; the group is `aria-invalid`, focus goes there. Script `TOO_LONG`: the textarea's own error (strong danger border, icon, message). `scriptHidden`: a line under the checkbox. No footer banner when each key has a mark.

**Student view, player only (no script, or hidden).** A column: the `<audio>` at the column width (native look), nothing else. The item `h3` above as `LessonItem` draws it.

**Student view, with transcript.**
- Under the player, `gap: var(--space-inline)`: `<details>`; the summary "Show transcript" in `--text-base`, `--weight-strong`, `--color-text`, with the native marker, `min-block-size: var(--row-action-size)`, the global focus ring. Closed: that row only.
- Open: `Content` below the summary, `min-inline-size: 0`, body text as the surrounding column, content `lang`; grows downward with the page (no max-height, no inner scroll of its own).

**Student view, no usable audio (a preview of an item with no valid file).** One muted `--text-base` line (`items.audio.previewEmpty`, UI `lang`), as Image's and Theory's `.empty`.

**"How students see it" and the lesson preview page.** The same View in the sunken box (padding `--space-group`, 300 ms delay). A ticked box shows the player alone.

**Outline row.** The existing row (`tAudio`, short name "Audio" / «Аудио», text): the first non-blank script line as written; with none, the type name alone; normal text colour; wraps, never clamped.

### Live-check items

For the PR "Live check" block (agents cannot do them; never proofs):

- **LC1.** `/teacher/courses/<c>/lessons/<l>`, teacher, `en`, Chrome and Safari (macOS, iOS if available): add an Audio item, upload a real MP3 (about 5 MB), play it in the editor and in "How students see it", seek by dragging the bar past the buffered part (Range), Save, reload. Reason: real decoding, Range and `Content-Disposition: inline` cannot be proven with a generated file.
- **LC2.** Same route: a real M4A (AAC, for example from Voice Memos) up to 30 MB, Chrome, Firefox, Safari: uploads, plays, seeks. Reason: M4A decoding differs by browser and is not in the e2e fixtures.
- **LC3.** `/student/courses/<c>/lessons/<l>`, a real student, 360 px, `en` and `ru`: the player full width, no horizontal scroll, "Show transcript" opens, a long script (20000 Cyrillic characters) wraps and scrolls with the page. Reason: the shot list is desktop only.
- **LC4.** Same page, DevTools request blocking of `/api/media/*`, then unblock: only the browser's own failed state shows (D1: no message, no retry); the page does not break. Reason: states a stub cannot make real.
- **LC5.** VoiceOver Safari and NVDA: Tab order Title, Choose file (or Cancel, or Replace audio), the player, Script, the checkbox, Save, Discard, then the preview's player and summary; the player is announced as "Audio"; the `<details>` announces its state; Save with no file focuses the area and its message is read once. Reason: names and descriptions differ by reader.
- **LC6.** A hidden script: the teacher sees the script in the editor and the row, the preview box and the student page show no summary. Reason: the backend omission is proven by item-audio R1-S7, not by the UI.
- **LC7.** `/teacher/...?item=<id>`, 1280 and 360, `ru`: the player at 360 in the editor; the sticky preview with an open long transcript scrolls fully. Reason: layout under real content.
- **LC8.** The editor's and the preview's players started together, and a second audio item on the page: the sounds overlap; no auto-pause is built (D12). Reason: behaviour a test does not cover.
- **LC9.** A script written one line per speaker, with and without an empty line between turns, in the preview and the student view: the single line breaks join into one paragraph (D2). Reason: `Content` has `breaks: false`; decide whether the hint of D2 is needed.
- **LC10.** The Russian copy («Текст записи», «Скрыть текст от учеников», «Показать расшифровку») read by a Russian-speaking teacher; a course in `en` with the UI in `ru` and the reverse: the script's `lang` follows the course, the summary and the player name follow the UI. Reason: D10, needs a native reader.
- **LC11.** 200% zoom and reduced motion on the editor and the student view; phone landscape. Reason: reflow and state visibility.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `project-rules.md` base rules: "All colours, fonts, sizes, spacing, radii and shadows are tokens ... CSS has no raw colours and no raw px or rem lengths ... `.ts` and `.tsx` files have no inline styles; pages in `frontend/src/pages/` import no CSS and set no `className`." "Buttons never touch fields, cards or each other."
- `project-rules.md#Resolved conflicts`: C3 "Reuse an existing token first; add a new token only when none fits, as a role-named token"; C5 changing an existing token is an engineer decision; C6 reduced motion keeps state feedback; C7 "Native elements first ... Never add key handlers to a `<button>`"; C9 and C18 touch floor 24 CSS px, controls `--control-height`; C10 "a message says what happened and how to fix it"; C14 "Empty states are text plus a `src/ui/` action. No image assets".
- `design-code.md#Direction`: "One accent ... for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Space and shape`: "A box is a surface fill plus a divider; a card is not wrapped around everything"; "Shadow only on overlays"; "Parents lay children out with `gap`; components do not carry outer margins."
- `design-code.md#States`: Focus "`--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`"; Hover "only under `@media (hover: hover)`"; Error "an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`"; Empty "text that says what is missing".
- `design-code.md#Components/Fields`: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart"; "Optional fields get '(optional)' in the label".
- `design-code.md#Components/Lesson and homework (student)`: "The text column is `--reading-width` ... audio is a native `<audio controls>` with a "Show transcript" `<details>`."
- `design-code.md#Components/Builder`: item row "type icon ... short type name ... then the item text (the first line ...)", "The text wraps and is never clamped"; Editor: "The student preview is 'How students see it', a `--color-surface-sunken` box in `--text-reading`"; the footer: Save, Discard and the status note; two columns from an editor of 50rem.
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "a field error keeps the focus on that field (web-client R17)"; "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language".
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; ru: formal «вы», buttons infinitives, messages imperatives, "a non-breaking space (U+00A0) between a number and its unit", "text wraps and is never truncated", always ё; item type "Audio / Аудио".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll (`specs/web-client` R7)"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping".
- `accessibility.md#Media alternatives (1.2)`: "audio gets a transcript, for example in a `<details>` element next to it"; `accessibility-wcag22.md` 1.4.2 Audio Control (no autoplay), 4.1.2 name and role, 3.1.2 language of parts; `accessibility.md#Error handling`: "Show each error under its field, set `aria-invalid="true"` ... and link the message with `aria-describedby`".
- `checklist.md`: Accessibility "Meaningful media needs captions, transcripts, or descriptions"; "Media controls need keyboard support"; Forms "Checkboxes/radios: label + control share single hit target"; Content Handling "Flex children need `min-width: 0`".
- `refactoring-ui-patterns.md#Form layout`: "One column for simple forms ... Labels above inputs"; `visual-criteria.md` 4 and 6: accent kept for actions and place, never for status; empty, loading and error states keep the layout steady.
- `critique-rubric.md` Nielsen 1, 5, 9, 10 and the personas Sam (names, announcements, keyboard) and Casey (phone, slow connection); the persona to add from the specs: the student who listens to a recording on a phone, next to a live call.

### Shot list

All 1280x800, `en`, teacher unless stated, into `frontend/screenshots/ui-item-audio/`; an MP3 fixture (or a routed small valid MP3) so the player draws in its loaded state; no "before" shots (new screens). Phone and `ru` are not shot (phone Playwright assertions and the live checks).

Full screens (4):
1. `editor-saved.png`: the builder with a saved item, an MP3, a two-speaker script, the box unticked, the sticky preview with the player and a closed transcript: the main working screen and the order of fields.
2. `editor-draft-empty.png`: a new draft: Title focused, the control first, empty script, the checkbox, the preview line: the first state and its density.
3. `student-lesson.png`: the `/student/...` lesson page: audio with the transcript closed above a theory item: the reading column.
4. `student-transcript-open.png`: the same page with the transcript open (a dialogue with speaker names in bold): `Content` inside the details.

Element crops (each with one reason):
5. `view-player-only.png`: no script or a hidden script: the bare player at column width.
6. `view-summary-focus.png`: the focus ring on "Show transcript" (native marker, hit area).
7. `editor-uploading.png`: the bar at a held percentage with Save disabled and the footer note.
8. `editor-replace.png`: the control with "Keep the current audio", the old player still shown.
9. `editor-errors.png`: `mediaId` `REQUIRED` with the script `TOO_LONG` at once (focus on the group).
10. `editor-invalid-format.png`: "Upload the audio again."
11. `outline-rows.png`: two rows: a script line, none (the type name alone).
12. `preview-box.png`: "How students see it" with the player and a closed summary (native summary on the sunken fill).
13. `preview-hidden.png`: the same with the box ticked: the player only.
14. `picker-open.png`: the open picker with the seventeen entries, "Audio" third in Material.
15. `view-no-audio.png`: the preview over a payload with no usable file: the one muted line.

Not shot, with the reason: the editor's loading state (the same native player, no frame); the lesson preview page (the same View as shots 3 and 4); the checkbox error line (unreachable from the UI, a unit test); a failed load (nothing of our own, D1); `ru` and 360 px (LC3, LC7 and the phone assertions).

## Risks / Trade-offs

- **Silent failed audio (D1).** A 404 or an expired session leaves a greyed player with no word (Chrome); the student cannot tell why. Accepted by the issue's "native only"; undo in "Decisions".
- **A dialogue collapses into one paragraph (D2).** `Content` has `breaks: false`; a one-line-per-speaker script renders as one paragraph unless turns are separated by an empty line. No hint is written; LC9 checks it.
- **Two players play at once (D12).** The editor and the preview load the same file; accepted, LC8.
- **Codec support in Playwright.** Chromium and WebKit may not decode a generated file or M4A; the tests assert attributes, the request and its status only, never playback (D13).
- **Safari and the media CSP.** The file response carries `sandbox; default-src 'none'`; whether Safari plays an `<audio>` over it is not verified (LC1, LC2).
- **`preload="metadata"` is a hint**; iOS may ignore it. The tests do not rely on it beyond the attribute and the request status.
- **PR conflicts.** Issue #479 (voice recording) will touch the same lists; the merge rule of tasks.md covers it.
