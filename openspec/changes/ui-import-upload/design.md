# Design

## Context

See `proposal.md`. On main (#439, `content-import` R1-R3): `POST /api/teacher/imports` (multipart `file`; 415, 413 with `limitBytes`, 409 with `limitBytes` and `maxImports`), `GET` the list (`page`, `size`), `GET .../{id}` (`status`, `pageCount`, `pages[{n,width,height}]`, `createdAt`, `expiresAt`), `GET .../{id}/pages/{n}/image`, `GET .../limits`, `DELETE`. `status` is always `ready` and only JPEG and PNG are listed. PDF, `processing`, `failed`, `failureCode`, `pagesRendered` and `pageCount: null` come with #548, which is not on main.

## Goals / Non-Goals

- Goal: the stored page is upright, and what the teacher sees are its stored pixels.
- Goal: a viewer that #502, #503 and #594 extend without reshaping it.
- Non-goal: PDF rendering or reading in the browser, a request timeout for the upload, a leave guard during an upload, a zoom control, file names (the backend keeps none).

## Decisions

### Routes

`/teacher/imports` (`ImportsPage`) and `/teacher/imports/:importId` (`ImportPage`, keyed by the id), inside `AppFrame` under `RequireRole role="TEACHER"`. Rejected: one route with `?import=`, which mixes the list's `page` with the viewer's `n` and gives no view change to focus on. No rail item matches these paths (`Rail.tsx` is not changed).

### `api/imports.ts`

`getImportLimits`, `listImports({page,size})`, `getImport(id)`, `deleteImport(id)`, `uploadImport` (over `uploadMedia`, unchanged, which needs only `id` and `sizeBytes` of the answer), `prepareImportImage` and `pageImageUrl(id, n)`. Parsers throw on a malformed body, as the others do.

The parsers and #548's absent fields:

- `status` must be `ready`, `processing` or `failed`; anything else is malformed (a load error).
- `failureCode` and `pagesRendered` are optional. Main sends neither: an absent or non-string `failureCode` on a failed import gives the generic text, an absent or non-number `pagesRendered` gives "Preparing pages…" alone.
- `pageCount` is a number or null (absent reads as null). A `ready` import needs `pages` with positive whole `n`, `width` and `height`; for other statuses `pages` is not read.
- #548 puts `failureCode` on the detail read and does not promise it on the list, so the list shows only the badge "Failed" and the viewer gives the reason.

### Re-encoding and the file type

`prepareImageWith` and `targetSize` of `media/prepareImage.ts` take an optional `{maxSide, quality}`; the defaults (2048, 0.85) and `prepareImage` stay. `prepareImportImage` takes the type from the first bytes (`sniffImageType`; `%PDF-` within the first 1024 bytes for a PDF, as #548 says):

- JPEG or PNG: decoded with `createImageBitmap(file, {imageOrientation: 'from-image'})`, at most 4000 px on the long side, JPEG at 0.92, PNG as PNG, `stripExif` kept.
- PDF, only when listed: the same bytes.
- Anything else, or a PDF that is not listed: the type message. A JPEG or PNG the browser cannot decode or encode: the "could not be read" message.

The result is always a plain `Blob`, never the picked `File`, so `uploadMedia` sends the part name `upload` and the file's own name does not leave the browser. The name is only shown on screen during the upload. Rejected: a copy of the re-encoding code (about 40 duplicated lines).

The size is checked on that Blob against `maxBytes` of its type.

### `ui/ImportUpload`

The shape of `ui/MediaUpload` (zone, `.over`, progress row, `ProgressBar`, attempt ref), written as its own component: `MediaUpload` is bound to the media endpoints. `isEditable`, `withName`, `hasFiles` and `handledPastes` move out of `MediaUpload.tsx` into a shared module that both import.

- Paste is a `document` listener while the upload area is shown. It takes `clipboardData.files` of any type, and does nothing when the target is a text field, a dialog is open (`dialog[open]`) or there is no file.
- Drop: `dragover` and `drop` carrying files are cancelled on `document` while the list page is mounted (`dropEffect = 'none'` outside the zone); only the zone uploads.
- Unmount aborts the attempt.

Errors, each in a `tabIndex={-1}` wrapper above the zone that gets focus:

| Failure | Text | "Try again" |
|---|---|---|
| Client type, or 415 | `errors.type` / `errors.typePdf` | no |
| Undecodable image | `errors.unreadable` | no |
| Client size, or 413 (`limitBytes`, else the loaded `maxBytes`; also a bare 413) | `errors.tooLarge` | no |
| 409 | read `/limits` again, the control staying busy: `usedImports >= maxImports` gives `errors.quotaCount`, else `errors.quotaBytes`; a failed read gives `errors.quotaAllowed` (the 409's `limitBytes`, the loaded `maxImports`) | no |
| No status (network) | `errors.network` | yes |
| Anything else, an unreadable 201 included | `errors.generic` | yes |

`ApiError` drops `maxImports`; nothing needs it, so `client.ts` is unchanged. The limits are also read again after a success and after a delete; a failed re-read keeps the last values. After "Cancel", a network error or an "anything else" failure the server may have stored the file, so page 1 of the list (`reloadFirstPage`, newest first, so a stored file shows) and the limits are read again, and no text claims that it was not stored.

On success "Choose file" takes focus only if focus is in the upload part or on `<body>`, the guard `MediaUpload` has.

### The list

`useVocabularyList` gets an optional third argument `{found: (total) => string, focusTarget: () => HTMLElement | null}`: the announcement of a response that is not a page of several, and the element that takes focus where the search field did. Without it nothing changes, so its existing tests stay. `reload` returns the promise of its load, for polling; its existing callers ignore it. The page uses `reload`, `reloadFirstPage` (after an upload that succeeded, was canceled or failed with a network or "anything else" error), `drop` and `goToPage`, which already keep other query parameters. Rejected: a second paged-list hook, which would duplicate the stale-answer and pager-focus rules.

With the option, a read that drops the row holding focus (after an upload, a cancel or a failure, or a poll) hands focus to `focusTarget`. Focus on a control that survives the read stays.

The page's `focusTarget` gives "Choose file", or the h1 when "Choose file" is absent (limits loading or failed) or disabled (an upload). Every use of "Choose file" as a focus target goes through it: after a delete, after "Try again" and when the pager vanishes. `PageHeader` gets an optional `titleRef` for its h1, which already has `tabIndex={-1}`.

As the design rules for a data table say, a pager stands above and below the table (the hook has the refs for both); no count stands beside the h1.

The table is the `DataTable` shape `primary-secondary-secondary-fit`, as the Students table: the date link with the contents line under it (primary), the status badge, the expiry, "Delete". No new preset. Delete is `DeleteDialog` of `LessonDialogs.tsx` as it is; a 404 (`onGone`) drops the row and shows the banner.

Dates: upload date and time in the browser's zone (`Intl.DateTimeFormat`, `dateStyle: 'medium'`, `timeStyle: 'medium'`, so two files of one minute differ; the same in `actionFor` and `statusChanged`), expiry with `formatLongDate`.

### Polling

A small hook used by both pages: while its caller says "follow", it calls the read 3 s after each answer (a `setTimeout` chain on the read's promise, one request at a time: the list passes `reload`, the viewer its own `getImport`), stops the timer while `document.hidden`, reads at once when the tab is visible again unless a read is still running, and clears on unmount (the viewer also aborts its request). The list follows while a shown row is processing and there is no load error; the viewer while the import is processing. Status changes are announced by a `LiveStatus`, unchanged answers are not.

### The viewer

- `n` is read with `PAGE_PATTERN` of `ui/listQuery.ts`. Once a ready import is known, a value that is not a page is removed by replace. A page change writes `n` (removed for 1) with replace.
- Left and Right are handled by a key handler on the viewer's own element (thumbnails, pager, image), ignored with a modifier.
- `Pager` does not move focus itself: the page hands focus from a pager button that became disabled to the other one, after a press and after an arrow key.
- The toolbar row above the image exists also for a one-page import and renders nothing while it has no control.
- From 64rem the thumbnail column is `position: sticky`, at most as high as the visible area, and scrolls on its own; the document still scrolls for the image. In both layouts a change of the current page (and the first render) scrolls the current thumbnail into view inside its strip by setting the strip's own scroll offset, so the document does not move. The column always ends inside the window, also while the page header is in view (Clarification 38).
- `ui/PageImage`: a wrapper exactly the size of the drawn image around one `<img>`, with a loading and a failed state and a `children` slot. Its "Try again" calls the page, which reads the import again first: 404 gives "not available", a lost session goes to login, otherwise the `<img>` is remounted. `ui/PageThumbnails`: the list of thumbnail buttons; a thumbnail that fails to load shows its page number. `ui/PageViewer`: the layout (pages import no CSS). Not `ImageFrame`, whose 4:3 frame has no place for an overlay.

### The query parameters

One helper builds the search part of every link from the current URL, keeping `courseId` and `lessonId` only; URL writes of `page` and `n` copy the previous parameters. "Back to the lesson" is shown when both are non-empty and goes to `/teacher/courses/{courseId}/lessons/{lessonId}`, both URL-encoded. The import pages send neither value to the backend, so a wrong value only leads to the lesson page's own not-found state.

### The entry link

A `ButtonLink` at the end of the head's row, after "Select": the specs say "Select" follows "Preview" (web-homework R1), which stays true. It leaves through `leaveItem` with `isPlainClick`, as "Preview" does, and gets an entry in `UnseenActions`. The edit of `LessonPage.tsx` is these two places.

### Privacy of uploaded files

The files are private. Ensured by: page images are read only by a same-origin `<img src="/api/...">` with the teacher's session cookie (the backend answers `private, no-store` and only for the owner); no `blob:` or `data:` URL is made; the upload goes only to the app's own origin, without the file's name; the new code writes nothing to the console, `localStorage` or `sessionStorage`, and no name, content or id is sent to another service. Scenario `web-import/R1-S19` holds this. Fixtures and screenshots use only pages drawn by the tests or by us, never a page of a real book.

No new dependency, no new token, no Flyway migration.

## What later changes may rely on

For #502, #503 and #594:

- **Page image box** (`ui/PageImage`): the wrapper is `position: relative` and exactly the size of the drawn image, with no padding or border between them (the edge is an outline); `children` is the slot for an overlay, positioned in fractions of the box.
- **Stored pixel size**: the `{n, width, height}` of `pages[]` is passed to it; rectangle fractions and the 32 px check use these, not the displayed size.
- **`image-orientation: none`** on every page image, so rectangles refer to the stored pixels.
- **Toolbar row** above the image, holding the pager, with room for a mode button; a place also for a one-page import.
- **A column for an editor from 50rem**: `ui/PageViewer` sizes the image by its own column (`max-width: 100%`), never by the window, so #502 can add a column beside it from 50rem.
- **`ui/PageThumbnails`** is its own component, scrolling itself and keeping the current page visible, a list with a slot per page for checkboxes and "drafted" marks (#503).
- **Arrow keys** are bound to the viewer region, not to `document`, so a region mode can take them.
- **The `n` query** selects the page, so a link can open a given page.
- **`courseId` and `lessonId`** are kept on every link and URL write.

## Where each scenario is proven

Vitest proves what jsdom can; Playwright only what needs a real browser. e2e runs only on `main` after the merge, so those tests wait for the state they read, depend on no font or macOS focus behaviour and run in the three projects (desktop-chromium, phone-chrome, phone-safari).

| Scenario | Proof |
|---|---|
| web-import/R1-S1, R1-S2 | Vitest, `pages/LessonPageImport.test.tsx` |
| web-import/R1-S3 to R1-S5, R1-S7 to R1-S18 | Vitest, `pages/ImportsPage.test.tsx` (fake XHR) |
| web-import/R1-S6 | Vitest, `api/imports.test.ts` (fake image engine) |
| web-import/R1-S19 | Vitest, `pages/ImportPage.test.tsx` |
| web-import/R1-S20 | e2e, `e2e/imports.spec.ts`, real backend, no mock |
| web-import/R2-S1 to R2-S9 | Vitest, `pages/ImportsPage.test.tsx` (fake timers for S8, S9) |
| web-import/R2-S10 | e2e; limits and list mocked |
| web-import/R3-S1 to R3-S13 | Vitest, `pages/ImportPage.test.tsx`; jsdom applies no CSS module, so R3-S1's `image-orientation: none` and no upscaling are read from the module CSS as text, as `ui/Button.test.tsx` does |
| web-import/R3-S14 | e2e, `e2e/imports.spec.ts`; import read and page images mocked (more than one page and `failed` cannot exist before #548) |
| web-content-items/R1-S27 | its existing tests (`ruPages.test.tsx`, `e2e/russianFit.spec.ts`), changed only where they walk past "Select" |
| web-content-items/R14-S1, R14-S9, R21-S2, R21-S3, R21-S10 | their existing Vitest and e2e tests, extended |
| web-content-structure/R9-S15, R20-S24 | their existing e2e tests, extended |
| web-homework/R1-S2 | its existing test in `pages/LessonPage.test.tsx`, extended |
| web-homework/R1-S13 | its existing e2e test, extended |

Drop and paste are proven in Vitest (R1-S10, R1-S11, R1-S15); real clipboard and drag gestures are live-check items. The rotated JPEG of R1-S20 is drawn on a canvas in the page and given an Exif block, as `e2e/mediaPrepare.spec.ts` does.

## Changed existing tests

Each checks as much as before, plus the new link.

| File | Test | Change |
|---|---|---|
| `pages/LessonPage.test.tsx` | [web-content-items/R21-S1] | the head row's list gains "Import from a file" |
| `pages/LessonPage.test.tsx` | [web-content-items/R21-S2] | the head row's text `RenamePreviewSelect` gains the new label |
| `pages/LessonPage.test.tsx` | [web-content-items/R21-S3] | the new link stands between "Select" and the first skip link |
| `pages/LessonPage.test.tsx` | [web-content-items/R21-S10], [web-homework/R1-S2] | the head row's Russian labels and the labels hidden in select mode gain the new one |
| `e2e/lessonPreview.spec.ts` | [web-content-items/R21-S2], [web-content-items/R21-S10] | the head row holds the new link too |
| `e2e/lessonPreview.spec.ts` | [web-content-items/R21-S3] | Tab and Shift+Tab pass the new link |
| `e2e/items.spec.ts`, `e2e/itemDraft.spec.ts` | [web-content-items/R14-S1], [web-content-items/R14-S9] | Tab passes the new link after "Select" |
| `e2e/items.spec.ts` | [web-content-items/R14-S2], [web-content-items/R14-S6], [web-content-items/R14-S7] | one more Tab on the way past the head |
| `e2e/partsPhone.spec.ts` | [web-content-structure/R9-S15] | the new stop in the Russian order |
| `e2e/lessonMarks.spec.ts` | [web-content-structure/R20-S24] | the new stop in the three orders |
| `e2e/lessonMarks.spec.ts` | [web-content-structure/R20-S14] | the head's controls take two rows at 1280 px, the measured space is two rows and the gap, still exact |
| `e2e/items.spec.ts` | [web-content-structure/R9-S38] | the window is 100 px higher, as the head takes one more row |
| `e2e/homeworkSelect.spec.ts` | [web-homework/R1-S13] | the labels of the unseen placeholders gain the new one |
| `i18n/copyRules.test.ts` | the Russian texts without Cyrillic | the list gains `imports.list.pdf` ("PDF") |
| `i18n/busyLabels.test.ts` | [web-client/R29-S5] | the list gains `imports.delete.confirming` |

The implementer greps `e2e/` and the lesson page tests for `homeworkSelect.start` and `'Select'` to find the rest, since e2e cannot be run before the merge. The `useVocabularyList` and vocabulary page tests stay unchanged, and so do `MediaUpload` and `prepareImage` tests.

## Text for `design-code.md` (not edited; PR block "Decisions to check")

The change ships with no rail item current on the import screens. Should the engineer prefer "Courses" to be current there (a one-line change of `ui/Rail.tsx` too), in `#Components/Rail and phone tab bar` replace "Courses on `/teacher` exactly and on `/teacher/courses/*`" with:

"Courses on `/teacher` exactly, on `/teacher/courses/*` and on `/teacher/imports` and below"

## Risks / Trade-offs

- [A 4000 px PNG photo stays above 10 MB] → the size is checked on the encoded Blob and said so.
- [`no-store` images: a 40-page import loads 40 thumbnails, and the selected page twice] → `loading="lazy"` with set sizes.
- [A JPEG shown rotated would make #502 crop the wrong area] → re-encoding and `image-orientation: none`, proven by R1-S20.
- [The `processing`, `failed` and PDF states are built to #548's text before its code] → parsed defensively; #548 keeps the names.
- [A change of the lesson head row wraps to two lines at 360 px] → the existing head-row height test and the live check.
- [MODIFIED delta blocks replace whole requirements at archive] → re-copy them from `main` first if it changed them.
- [Vocabulary announcements change with the hook's option] → the option is optional and the existing tests run.
- [An HEIC photo] → `accept` lists only JPEG and PNG, so iOS is expected to convert (not verified, live check).

## UI design

### Screens touched

`/teacher/imports` (new), `/teacher/imports/:importId` (new), the lesson page's head.

### Layout

```
Imports list, 1280                              360
Back to the lesson                              [<] Lesson
Import from a file                                  Import from a file
(error banner)
+ - - - - - - - - - - - - - - - - - +           + - - - - - - - - +
  [Choose file]                                  [Choose file]
  Drop a file here or paste a screenshot         Drop a file here or ...
+ - - - - - - - - - - - - - - - - - +           + - - - - - - - - +
page.jpg  2 MB  [=====     ] 50%  Cancel        formats, usage, retention
formats, usage, retention                       [<] Page 1 of 2 [>]
              [<] Page 1 of 2 [>]               date (link)      [Ready]
Uploaded            Status   Expires   Delete   Image, 1 page    Deleted on ...
date (link)         [Ready]  Deleted.. Delete   [Delete]
Image, 1 page                                   [<] Page 1 of 2 [>]
              [<] Page 1 of 2 [>]

Viewer, 1280                                    360
Back to imports                                 [<] Imports
Imported file   Deleted on ...                      Imported file
+--------+  [<] Page 1 of 3 [>]                 [1][2][3] ->  (scrolls alone)
| thumb 1|  +------------------------+          [<] Page 1 of 3 [>]
| thumb 2|  |        page image      |          +----------------+
| thumb 3|  +------------------------+          |   page image   |
+--------+ (sticky, scrolls alone)              +----------------+
```

### States per screen

Imports list:

- Upload part: limits loading "Loading…"; limits failed `ErrorWithRetry`, no control; idle; drag over; preparing; uploading (name, size, bar, percent, "Cancel"; "Choose file" disabled); canceled; success with "Open"; error banner; "Only one file at a time."
- List: loading "Loading…"; load error `ErrorWithRetry`; empty text; rows with `Ready`, `Processing`, `Failed`; delete dialog, busy and error; "File deleted."; gone banner.

Viewer: loading; load error with retry; not available (text and link to the list); processing (neutral banner, count line); failed (danger banner); ready with several pages; ready with one page (no strip, no pager); image loading; image failed with retry.

Lesson head: the fourth quiet control; its unseen placeholder while loading.

### Copy

One new block `imports.*` in `en.json` and `ru.json`, nothing reordered. In `ru`, a one-letter word is followed by U+00A0, and plurals have `one`, `few`, `many`, `other`. Sizes go through `formatBytes`.

| Key | en | ru |
|---|---|---|
| `title`, `entry` | Import from a file | Импорт из файла |
| `back` / `backParent` | Back to the lesson / Lesson | Назад к уроку / Урок |
| `backToList` / `listParent` | Back to imports / Imports | Назад к импорту / Импорт |
| `upload.choose` | Choose file | Выбрать файл |
| `upload.hint` | Drop a file here or paste a screenshot | Перетащите файл сюда или вставьте снимок экрана |
| `upload.formats` | JPEG or PNG, up to {{size}}. | JPEG или PNG, до {{size}}. |
| `upload.formatsPdf` | JPEG or PNG up to {{size}}, PDF up to {{pdfSize}}. | JPEG или PNG до {{size}}, PDF до {{pdfSize}}. |
| `upload.usage` | Used: {{used}} of {{quota}}, {{count}} of {{max}} files | Занято: {{used}} из {{quota}}, файлов: {{count}} из {{max}} |
| `upload.retention` (plural) | Files are deleted after {{count}} days. | Файлы удаляются через {{count}} дней. |
| `upload.limitsFailed` | The upload limits could not be loaded. | Не удалось загрузить ограничения на загрузку. |
| `upload.preparing` / `uploading` | Preparing {{name}}… / Uploading {{name}}… | Подготовка {{name}}… / Загружается {{name}}… |
| `upload.progressName` | Upload progress: {{name}} | Ход загрузки: {{name}} |
| `upload.cancel` / `canceled` | Cancel / Upload canceled. | Отмена / Загрузка отменена. |
| `upload.uploaded` / `open` | {{name}} uploaded. / Open | Загружено: {{name}}. / Открыть |
| `upload.oneFile` | Only one file at a time. | Только один файл за раз. |
| `errors.type` / `typePdf` | Use a JPEG or PNG image / Use a JPEG or PNG image, or a PDF | Выберите изображение JPEG или PNG / Выберите изображение JPEG или PNG либо PDF |
| `errors.unreadable` | This image could not be read. Save it again and upload it. | Не удалось прочитать изображение. Сохраните его заново и загрузите. |
| `errors.tooLarge` | The file is larger than {{limit}} | Файл больше {{limit}} |
| `errors.quotaBytes` | No space left: {{used}} of {{quota}} used. Delete files you no longer need. | Нет места: занято {{used}} из {{quota}}. Удалите ненужные файлы. |
| `errors.quotaCount` (plural) | You already have {{count}} of {{max}} files. Delete files you no longer need. | У вас уже {{count}} из {{max}} файлов. Удалите ненужные файлы. |
| `errors.quotaAllowed` (plural) | No space left. The limit is {{quota}} and {{count}} files. Delete files you no longer need. | Нет места. Лимит: {{quota}}, файлов: {{count}}. Удалите ненужные файлы. |
| `errors.network` | The connection was lost. Check the list before you try again. | Соединение потеряно. Прежде чем повторить, проверьте список. |
| `errors.generic` | The upload may not have finished. Check the list before you try again. | Загрузка могла не завершиться. Прежде чем повторить, проверьте список. |
| `list.label` | Imported files | Загруженные файлы |
| `list.uploaded` / `status` / `expiry` / `actions` | Uploaded / Status / Expires / Actions | Загружен / Статус / Срок хранения / Действия |
| `list.empty` | No imported files yet. Add one with Choose file above. | Файлов пока нет. Добавьте файл кнопкой «Выбрать файл» выше. |
| `list.loadFailed` | Your files could not be loaded. | Не удалось загрузить файлы. |
| `list.found` (plural) | {{count}} file(s) | {{count}} файл / файла / файлов / файла |
| `list.image` / `pdf` | Image / PDF | Изображение / PDF |
| `list.pages` (plural) | {{count}} page(s) | {{count}} страница / страницы / страниц / страницы |
| `list.expires` | Deleted on {{date}} | Будет удалён {{date}} |
| `list.statusChanged` | File of {{date}}: {{status}} | Файл от {{date}}: {{status}} |
| `list.deleted` / `gone` | File deleted. / This file no longer exists. | Файл удалён. / Этого файла больше нет. |
| `status.ready` / `processing` / `failed` | Ready / Processing / Failed | Готово / Обрабатывается / Ошибка |
| `delete.action` / `actionFor` | Delete / Delete: file of {{date}} | Удалить / Удалить: файл от {{date}} |
| `delete.title` / `body` | Delete this file? / The file and its pages are removed. Exercises you already saved stay. | Удалить этот файл? / Файл и его страницы будут удалены. Уже сохранённые упражнения останутся. |
| `delete.keep` / `confirm` / `confirming` | Keep file / Delete file / Deleting… | Оставить / Удалить файл / Удаление… |
| `viewer.title` | Imported file | Импортированный файл |
| `viewer.page` | Page {{number}} | Страница {{number}} |
| `viewer.pageOf` | Page {{page}} of {{pages}} | Страница {{page}} из {{pages}} |
| `viewer.thumbnails` | Page thumbnails | Миниатюры страниц |
| `viewer.loadFailed` / `imageFailed` | This file could not be loaded. / This page could not be loaded. | Не удалось загрузить файл. / Не удалось загрузить страницу. |
| `viewer.notAvailable` | This file is not available. It may have been deleted or it expired. | Файл недоступен. Возможно, он удалён или срок его хранения истёк. |
| `viewer.processing` / `ready` | Preparing pages… / Pages are ready. | Подготовка страниц… / Страницы готовы. |
| `viewer.pagesSoFar` (plural) | {{count}} page(s) so far | Готово страниц: {{count}} |
| `failure.PDF_ENCRYPTED` | This PDF is protected with a password. Upload a copy without one. | Этот PDF защищён паролем. Загрузите копию без пароля. |
| `failure.PDF_UNREADABLE` | This PDF could not be read. Save it again and upload it. | Не удалось прочитать этот PDF. Сохраните его заново и загрузите. |
| `failure.PDF_TOO_MANY_PAGES` | This PDF has too many pages. Split it and upload a part. | В этом PDF слишком много страниц. Разделите его и загрузите часть. |
| `failure.IMPORT_QUOTA_EXCEEDED` | There is not enough space for the pages. Delete other files and upload again. | Для страниц не хватает места. Удалите другие файлы и загрузите снова. |
| `failure.unknown` | The file could not be processed. Upload it again. | Не удалось обработать файл. Загрузите его снова. |

Reused: `ui.tryAgain`, `ui.loading`, `adminTeachers.pager.*`, the lesson page's discard dialog. `list.found` is only the announcement of the list, not a count in the header.

### A11y

- Tab order, list: back, "Choose file" ("Cancel"), top pager, rows (date link, "Delete"), bottom pager. Viewer: back, thumbnails, pager, image area (`tabindex="0"`, `role="group"`, named "Page n of m"). The order follows the visual order at both widths.
- Announcements: upload start and end by `LiveStatus` and `StatusMessage`, no per-percent speech; a page change "Page n of m"; processing only start, ready and failure; errors `role="alert"`.
- `<progress>` named "Upload progress: {name}"; "Delete" has `aria-label` "Delete: file of {date, time}"; the page image's `alt` is "Page n of m"; thumbnails are buttons named "Page n" with `alt=""`.
- Focus: "Cancel" while uploading when the upload started from the control, "Choose file" after cancel, and after success only if focus is in the upload part or on `<body>`; the alert's wrapper after an error; after a delete the next row's link, else the previous, else "Choose file"; a focused row that a read drops from the list gives "Choose file"; in the viewer, "Try again" that had focus gives it to the image area group (page image) or the h1 (failed import read), and to the h1 when the answer is 404; a page change keeps focus, a pager button disabled by a press or an arrow key hands it to the other one. The h1 replaces "Choose file" wherever it is absent or disabled.
- Keys: Left and Right in the viewer only.

### Components and tokens

Reused: `Page layout="full"`, `PageHeader` (with the new `titleRef`), `BackLink`, `TitleBar` back, `Button`, `ButtonRow`, `ButtonLink`, `DataTable`, `Pager`, `StatusBadge` (ready success `right`, processing neutral `clock`, failed danger `wrong`), `StatusMessage`, `LiveStatus`, `ErrorWithRetry`, `ProgressBar`, `DeleteDialog`, `TextLink`, `Text`. New: `ui/ImportUpload`, `ui/PageImage`, `ui/PageThumbnails`, `ui/PageViewer`. New tokens: none. Used in the new CSS: `--thumbnail-width`, `--content-width`, `--list-width`, `--space-*`, `--color-*`, `--radius`, `--border-width(-strong)`, `--selection-bar-width`, `--control-height`.

### Visual plan

**Imports list** (layout `full`, density as the Students page)

- Hierarchy: 1 the h1 and the upload zone with the primary "Choose file"; 2 the list; 3 muted formats, size limit, usage and retention.
- Order: back link, header, error banner, zone, file row with progress, status lines, notes, top pager, list, bottom pager.
- Zone: the dashed box of `MediaUpload`, at most `--content-width`; drag over: accent border and `--color-accent-subtle`.
- Error retry buttons are secondary, so "Choose file" stays the one primary.
- 360: title bar; zone buttons wrap; rows are `DataTable` blocks (date and contents with the badge and expiry, then "Delete"); no horizontal scroll.

**Viewer**

- Hierarchy: 1 the page image on `--color-surface` with a `--color-divider` edge outside the image box; 2 the pager; 3 thumbnails and the muted expiry.
- From 64rem: grid `--thumbnail-width` | `minmax(0,1fr)`, gap `--space-block`; thumbnails a vertical list; the toolbar row above the image; the image `max-width: 100%`, natural size at most; the thumbnail column is sticky, at most as high as the visible area, and scrolls on its own; the document scrolls for the image.
- 360: thumbnails a horizontal strip that alone scrolls, then the pager, then the image at full width.
- The current thumbnail is kept visible inside its strip at both widths.
- Selected thumbnail: `--color-accent-subtle` with the `--selection-bar-width` bar and `aria-current="true"`.

**Lesson head**: a fourth quiet `plus` control "Import from a file"; wraps at 360.

### Live-check items

- `/teacher/imports`, teacher, en and ru, 360 px: empty list, list with rows, long Russian zone and error copy (phone and `ru` are not shot).
- `/teacher/imports`, teacher, en, desktop Safari and Chrome: paste a screenshot (Ctrl/Cmd+V) and drop a file, also onto the page outside the zone (real clipboard and drag).
- `/teacher/imports`, teacher, en, phone: a photo from the camera roll (HEIC phone); upright after upload, progress and "Cancel" (real device encoding).
- `/teacher/imports/<id>`, teacher, en, 360 px and 200% zoom: hand-drawn portrait and landscape pages fit, no horizontal scroll, orientation upright.
- `/teacher/imports/<id>`, teacher, en, keyboard only: Left and Right inside and outside the viewer. Several pages cannot be checked by hand before #548.
- `/teacher/imports` and `/teacher/imports/<id>`, teacher, ru, 1280 px: zone, error, list, delete dialog and viewer texts wrap cleanly (`ru` is not shot).
- Lesson page, teacher, ru, 360 and 1280 px: the head wraps cleanly; with unsaved item changes the link asks first.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "one primary per group. Secondary: surface fill, control border. Quiet: transparent, text colour, hover fill. Danger: ... only for the destructive confirmation inside a dialog." (design-code.md#Buttons, icons and tooltips)
- "Create and page-level quiet actions are icon + word in text colour ... Their icon is `plus`." (design-code.md#Buttons, icons and tooltips)
- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (design-code.md#Direction)
- ""Selected" ... = `accent-subtle` fill plus the same 3px bar. The 3px bar is reserved for these two meanings" (design-code.md#Direction)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... Page loading is the text "Loading…" in the page body, with no spinner or skeleton" (design-code.md#States)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets" (design-code.md#States)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`" (design-code.md#States)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`." (design-code.md#Components/Banner)
- "The safe choice comes first ... First focus skips the head close button" (design-code.md#Components/Dialog)
- "`role="table"` ... Header cells stay `th` with `scope="col"`." ; "With one page (or a search with few results) the pagers are not rendered and reserve no space." ; "While a new view loads the old rows stay and the list area has `aria-busy="true"`" (design-code.md#Components/Data table)
- "A flex row: the title and the count (muted) on the left, the page action on the right" (design-code.md#Components/Page header)
- "Wide is `64rem` and up (rail); narrow is below (tab bar, title bar)." ; "At 360 every page fits without horizontal scroll" (design-code.md#Layout and screens)
- "A query-only change made by a page's own controls (a search commit, a pager press) is not a view change" ; "When the pressed control disappears, focus moves to a named target, never to `<body>`" (design-code.md#Accessibility)
- "UI copy is neutral, sentence case, second person, no apologies" ; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping" ; «Удаление…» busy labels are nouns, buttons are infinitives (design-code.md#Copy and languages, #Layout and screens)
- "A token is still added only when no existing one fits" ; pages "import no CSS and set no `className`" (project-rules.md#Base rules, design-code.md#Tokens/Rename map from today's tokens)
- "A message says what happened and how to fix it." (project-rules.md#Resolved conflicts, C10)
- "Drag/swipe/pinch/path gestures need tap/click and keyboard alternatives" ; "An image element needs explicit `width` and `height` attributes" ; "Below-fold images: `loading="lazy"`" ; "Destructive actions need a confirmation in a native `<dialog>`" ; "URL reflects state" (checklist.md#Rules)
- "Interactive targets must be at least 24 × 24 CSS pixels" ; "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Operable, #Robust)
- "Is there one clearly primary element per screen, and does it read first?" ; "Do empty, loading and error states keep the layout steady, with no jumps?" (visual-criteria.md#1. Hierarchy, #6. Density)

### Shot list (desktop 1280x800)

Every picture in them is drawn by us.

1. `imports-empty`: full screen, new teacher (the empty state).
2. `imports-list`: full screen with two hand-made images, limits and retention note (the usual state).
3. `imports-viewer`: full screen, one page (no strip, no pager).
4. `imports-viewer-pages`: full screen with a mocked detail of 3 pages, named as mocked (strip and pager cannot exist before #548).
5. `lesson-head`: crop of the lesson head, before and after (the look changes).

Crops:

- `upload-progress`, `upload-error`, `upload-dragover`: new zone states.
- `upload-preparing`, `upload-canceled`, `upload-one-file`: new status lines under the zone.
- `upload-success`: the new success line with "Open".
- `upload-limits-failed` (mocked): the upload part without its control.
- `list-status` (mocked, needs #548): the `Processing` and `Failed` badges; shot 2 has `Ready` only.
- `delete-dialog`: the dialog's new text.
- `viewer-processing`, `viewer-failed` (mocked, need #548): the two banners.
- `viewer-not-available`: a new state of the page.
- `viewer-image-failed` (mocked): the alert in the image's place.
- `viewer-thumbnail-failed` (mocked): a thumbnail whose image failed, with its page number (Clarification 38).
