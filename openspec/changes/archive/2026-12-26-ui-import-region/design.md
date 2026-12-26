# Design

## Context

See `proposal.md`. On main:

- `pages/ImportPage.tsx` (#501) shows a page through `ui/PageViewer` (thumbnails, toolbar row, image area group with `tabIndex=0`, arrow keys on the viewer element) and `ui/PageImage`, a box exactly the size of the drawn image with a `children` slot that nothing uses yet. It has no leave guard.
- `GET /api/teacher/imports/extractors` answers `{types}`, sorted by code. `POST /api/teacher/imports/{id}/pages/{n}/extract` takes `{courseId, rect:{x,y,width,height}, type}` and answers `{type, payload, answerSource: "page"|"suggested"|null}`; nothing is stored, no title. The server's rounding and 32 px rule are in `PageCropper.region`: each edge `round(fraction * side)`, the width the difference, capped at the side; either side under 32 is 400 on `rect.width`/`rect.height`.
- `ui/EditorPane` has a local-draft mode (`draftNumber`); `ui/LeaveGuard` asks on in-app ways out and cancels `beforeunload` while the registered page is unsaved.

## Goals / Non-Goals

**Goals:** a region that reaches the server as exactly the pixels the client checked; no paid draft lost or saved twice by the page's own doing; a mode that #594 and #503 extend.

**Non-Goals:** drawing by measuring the DOM; a timeout in the client (the server ends the call); keeping a draft across reload or browser Back; several regions; reading `Retry-After`.

## Decisions

### Geometry: `ui/regionGeometry.ts`

Pure functions over integer stored pixels of the page (`pages[n].width/height`); `Rect = {left, top, width, height}`. State is never held in CSS pixels, so a resize of the window or a zoom needs no work. No DOM, no React.

| Function | Does | Vitest cases |
|---|---|---|
| `pagePoint(client, box, page)` | client point to page pixel, rounded, clamped to `0..W`, `0..H` | inside; outside each edge; a box smaller and equal to the page |
| `rectFromCorners(a, b)` | the rectangle of two points in any order (dragging and two corners) | all four directions; equal points |
| `moveRect(rect, dx, dy, page)` | move, size kept | each edge and corner of the page |
| `resizeByHandle(rect, handle, point, page)` | 8 handles; past the opposite edge the rectangle turns over | each handle; crossing one and both edges |
| `resizeByStep(rect, dx, dy, page)` | keys: right and bottom edge only, `left` and `top` never change. Growing: `min(side + d, pageSide - start)`. Shrinking: `max(side + d, min(side, 32))`, so a side under 32 does not shrink | grow, shrink to 32, at the right and bottom edge, from a side under 32 (shrink: unchanged; grow: one step) |
| `hitTest(rect, point, radius)` | the nearest handle within `radius`, else `inside`, else `outside`; `radius` is 24 CSS px for a mouse and 44 otherwise, halved, in page pixels | each handle; inside; outside; overlapping handles of a small rectangle |
| `centredRect(page)` | `left = round(W/4)`, `top = round(3H/8)`, `width = round(W/2)`, `height = max(32, round(H/4))` | a tall, a wide and a 32 px page |
| `tooSmall(rect)` | `width < 32 \|\| height < 32` | 31, 32 on each side |
| `keyStep(page)` | 1% of each side, at least 1 | 1000 by 2000; 32 by 32 |
| `toFractions(rect, page)` | `{x: left/W, y: top/H, width: width/W, height: height/H}` | the round trip below |
| `toPercent(rect, page)` | four whole percentages for the announcement | 37.5 to 38 |

**Round trip through the server's formula.** A test copies the formula of `PageCropper.region` (`l = round(x*W)`, `w = min(W, round((x+width)*W)) - l`, same for y) and asserts that `toFractions` gives back the same rectangle, and `x + width <= 1 + 1e-9` (`CropRequest.Rect`), for every left and width of pages of 33, 1000, 1240, 1754 and 2999 pixels and for edge rectangles of a 4000 by 4000 page. So the client's 32 px check is the server's.

### `ui/RegionSelect` (the overlay)

Rendered in the slot of `PageImage`, only when the image has loaded: an element over the whole image (`role="application"`, `tabIndex=0`, `aria-label`, `aria-describedby` the help) holding an SVG with percentage attributes (no inline style, no resize code), handle circles sized by token, a corner mark. Read-only (no handles, no listeners, not focusable, no `touch-action` of its own) while a draft is open.

- Pointer events for the drag: primary button, `setPointerCapture`, `preventDefault` on `pointerdown` and then `focus()`; the box is read with `getBoundingClientRect` in the handler. A move under 4 CSS px is no drag. `pointercancel`, `lostpointercapture` during a drag, window `blur` and a second pointer (a pinch) restore the rectangle of before the drag.
- Two corners listen to `click` (mouse, finger, assistive technology; Playwright `tap()` in all projects). A `click` after a drag is ignored; the flag is reset at each `pointerdown`. A click without a drag always sets a corner, also inside the region.
- Keys are handled on the surface; arrows, Enter and Escape call `preventDefault` and `stopPropagation`; with Ctrl, Alt or Meta they are left alone.
- Enter with no region makes the centred one. A keydown of Enter on an existing region arms it, and the surface's keyup calls the page's Enter callback, which focuses "Get draft" and does nothing when that button is not shown. The button gets no key event of that press, so a held Enter cannot send a paid request.
- CSS of the surface: `touch-action: pinch-zoom`, `user-select: none`, `-webkit-touch-callout: none`; the image gets `draggable={false}`.

Rejected: positioned `div`s (need `style.setProperty` and resize handling); a canvas (no element per handle, redraw on resize).

### Where the state lives

`ImportPage` holds the mode, region, type, course and draft; new page components hold the setup column and the draft block (pages import no CSS; layout goes into `ui/`). `ui/PageViewer` gets a second column beside the image and a way to drop the area's tab stop (draft column: see "Draft layout"); `ui/PageImage` renders its `children` only when loaded. The draft block does not depend on the pages being shown, so a 404 of a later import read leaves the draft. In the mode the viewer's arrow handler does nothing.

`api/imports.ts` gains `listExtractors(signal)` and `extractDraft(importId, n, {courseId, rect, type}, signal)`. Parsers throw on a malformed body; `answerSource` is `page`, `suggested`, null or absent (null); the payload must be an object. `apiRequest` has no timeout, so the request lasts as long as the server takes.

A type is offered when the server lists it and `entryFor(code)` exists in the registry (none of the seven types the server lists needs a target language). Order: that of the item type picker (catalogue groups). The content language is the course's `targetLanguage ?? instructionLanguage`.

### State machine

| State | What the teacher sees | Locked | Leaves to |
|---|---|---|---|
| off | viewer of #501, "Select exercise" | - | selecting |
| selecting | surface, type, course, "Get draft" | - | off ("Done", second Escape), requesting |
| requesting (with its follow-up reads) | busy "Get draft", "Cancel" | thumbnails and pager (presses ignored), "Done" (disabled), surface, type, course (disabled) | selecting (Cancel), failed, draft, off (import not ready or gone) |
| failed | selecting plus the alert | - | requesting, selecting, off |
| draft | editor, lesson, part, read-only region | page, region, type, course; thumbnails, pager, "Done" hidden | selecting (confirmed Discard, or saved) |
| saving (with the reads after a 404) | draft, "Saving…" | also "Discard", lesson, part; the Title field and the type's editor (`inert`) | draft (failure), selecting (201) |

The alert stays until the next request, a page change or "Done". "Item saved." stays until the next region is started (first corner, drag or key), the next request, a page change or "Done". "Done" and a page change drop the region; type and course stay. The chosen lesson and part are held with their course id in `ImportPage` and outlive the draft.

**What drops a late answer.** Each extraction has its own `AbortController` and attempt number, which cover its follow-up reads too: Cancel and unmount abort them, and an answer whose attempt is not the current one is ignored. An in-flight ref, set before the first `await`, makes a double press one request (the same for Save). A lessons or parts read carries the course or lesson it was made for and is ignored when the choice has moved on. A save answered after unmount does nothing.

### Draft safety

| How a draft could be lost or saved twice | What stops it |
|---|---|
| "Back to imports", phone back, rail, profile menu, log out | `useLeaveGuardRegistration(draftOpen \|\| saving, ask)`; the page's own links call `guardClick`/`leave`; `DiscardChangesDialog` |
| Reload or tab close | Today `ImportPage` registers nothing, so nothing warns; with the registration the browser's own prompt appears while a draft is open or saving. `LeaveGuard` is not changed |
| Browser Back or Forward | Not intercepted, the existing behaviour of `LeaveGuard` (#666). Not widened here; the draft is lost |
| Session ends (401) | The existing session-ended flow goes to login; the draft is lost, as in the lesson editor |
| "Discard", Escape | "Discard" asks; Escape never discards |
| Typing while a save runs, which the 201 would drop | The fields are `inert` while saving |
| Leaving while a save runs, then making the item again | The dialog's `body` is `imports.region.leaveSavingBody`: the item may already be in the lesson. The request is not aborted; its late answer does nothing |
| Page change, type or course change | Hidden or locked while a draft is open |
| Window crosses 64rem | Title and payload are the page's state; the editor may mount again |
| The "add a part" link | Opens in a new tab |
| A later import read answers 404 | The draft block stays |
| The image fails | The draft block does not depend on it |
| Failed save | The draft stays whatever the answer |
| Double press on "Save" | In-flight ref; busy button |
| Outcome unknown (network, 5xx, unreadable 201) | The page does not retry and says the item may exist, with a link to the lesson. The backend has no idempotency key, so a second press is the teacher's choice |

### Save

As the lesson page's first save: run the check the editor registered (nothing sent if it finds errors), then `createItem(courseId, lessonId, partId, type, payload, normaliseTitle(title))`. Without a lesson or part, the field message and no request. While it runs, `EditorPane` gets `lockWhileSaving`. After a failure focus goes to the first invalid field or select, else to "Save" (found in the form `onSave` was given), and only when it is on `<body>` or still where the press left it (the disabled "Save" and the inert fields drop it). Failures, with `saveErrorsFor` and `withUnshownBanner` of `pages/saveErrors.ts`:

- 400 field errors at the fields; 409 `ITEM_LIMIT_REACHED` and other 4xx: the footer banner as for any item.
- 404: keep the draft, read lessons and parts again, show `items.moveTo.targetGone`; when the course itself is gone, `coursePicker.gone`, and only "Discard" remains useful (the course is fixed until then). The save stays busy until these reads end; when one fails, `items.moveTo.loadFailed` with "Try again".
- No `ApiError` with a 4xx status (network, 5xx, unreadable 201): the banner key is `imports.region.maybeSaved`, and "Open the lesson" (new tab) is the `bannerAction` under it, with the lesson of the request that was sent, not the one chosen later.
- 401: the session-ended flow.

Preselection: the first draft takes `lessonId` and `partId` of the URL when listed; a later draft of the same course takes the lesson and part chosen before, after Save and after Discard, when still listed; a draft of another course takes neither. Otherwise: the only lesson or none; the only part, else the last. A full part is known only from the 409.

After "Check again" or the pickers' "Try again" focus goes to the first select that appeared, else to the "Check again" or "Try again" that is shown now, else to the editor heading; focus moved elsewhere stays.

The draft given to `EditorPane`: a synthetic item (`id: 'new'`, `title: null`, the answered payload), `draftNumber` counted per draft, `partTitle` undefined until a part is chosen (then the position line shows), `phone` below 64rem. Its `notice` holds the lesson and part selects and, under them, the suggestion banner, in a `ui` component as wide as the column. The editor's `draftPayload` of the registry is not used.

### Draft layout

From 64rem the image and `EditorPane` are two equal columns. The pane is used as in the lesson builder (`.pane`: sticky, `100vh`, own scroll, footer at its bottom), with no change of its CSS. Its section is the direct child of a flex container that stretches to the height of the row (`PageViewer`'s second column), which is what `flex: 1` and `position: sticky` need; the image scrolls with the document. Nothing stands above the pane in its column. Below 64rem the editor follows the image in one column. At every width, when the draft opens, the heading is focused with `preventScroll` and the editor's top is brought to the window's top (`scrollIntoView({block: 'start'})`, no smooth scroll; the page's end may stop it earlier, and then the footer is in the window too), so "Save" is inside the window.

### Failures of the request

The page keeps the code, not the text, so a language switch translates it. Texts in "Copy".

| Failure | Text key (`imports.region.errors.*`) | Way on |
|---|---|---|
| 422 `NOTHING_RECOGNISED`, `NOT_THIS_TYPE` | by code | region, type |
| 422 `EXTRACTION_INVALID` | by code | Try again, type, region |
| 422 `PAGE_UNREADABLE` | by code | link "Back to imports" |
| 503 `LLM_UNAVAILABLE` | by code | Try again |
| 429 `LLM_LIMIT_REACHED`, 503 `LLM_BUDGET_EXHAUSTED` | by code | none today |
| 429 `RATE_LIMITED`, 504 `LLM_TIMEOUT` | by code | Try again |
| 502 `LLM_PROVIDER_ERROR`, 500, any other code or status, unreadable 200 | `generic` | Try again |
| No status (network) | `network` | Try again |
| 400 on `rect.*` | `imports.region.tooSmall`: no alert; the field message by the image, focus on the selection, until the region changes | region |
| 400 on `type` | `UNKNOWN_TYPE`; types read again | type |
| 404 | the import is read again: 404 gives the viewer's "not available"; else courses are read again: course gone gives `coursePicker.gone`, else `generic` with Try again | course |
| 409 `IMPORT_NOT_READY` (#1167) | the import is read again: the viewer's processing or failed state; still ready gives `notReady` | Try again |
| 401 | the session-ended flow | - |

The reads of rows 400 on `type`, 404 and 409 belong to the request: the busy state stays, "Cancel" aborts them and a late answer is dropped. When one fails (other than the 404 of the import), the alert shows `generic`, or `network` with no status, with "Try again". A type or course that is no longer listed is cleared.

Works with and without #1167: without it the 409 never comes.

### Shared files changed

`ui/EditorPane`, three optional additions, the lesson page unchanged: `partTitle` optional, with no position line without it; `lockWhileSaving`, which sets `inert` while `view.saving` on a wrapper of the Title field and the type's editor (the wrapper is always rendered, so the editor is not mounted anew; the footer is outside it); `bannerAction`, shown as the footer's existing `bannerActions` under a save-error banner. `ui/TextLink`: optional `target` (with `rel="noopener"`), which adds the hidden text `content.opensInNewTab` to the link. `ui/PageImage`, `ui/PageViewer`: as above. `Pager`, `PageThumbnails`, `EditorFooter`, `EditorPane.module.css` and the item editors are not changed.

### Privacy

The region goes only to the app's own origin as four numbers; the page image stays the `<img>` of #501; the new code writes nothing to the console or storage (constitution §5). Fixtures, tests, shots and the one manual real extraction use our own invented texts and drawn pages, never a page of a book.

No new dependency, no new token, no identity, no `design-code.md` edit, no Flyway migration.

## Risks / Trade-offs

- [A teacher cancels twice and asks again: 429 with no visible cause, the server still running the canceled calls] → the `RATE_LIMITED` text says that a canceled request counts until it ends; no text promises the server stopped.
- [A portrait page fills a phone screen and one finger cannot scroll past it] → "Done" above the image, pinch and two-finger pan stay.
- [The browser's native image drag or iOS callout swallows pointer events] → the CSS and attributes of the overlay; live check on real phones.
- [The accent outline is invisible on a dark page] → a surface-colour halo under it.
- [The editor's footer may not fit beside the page even at 64rem, or may fit at 50rem] → checked in the first working shots and reported in "Decisions to check"; 64rem stays (D1, 32).
- [A draft has no preview before the first save, so a formula is not seen rendered] → existing behaviour of a draft, unchanged.
- [`suggested` cannot be seen with a theory draft] → mocked in tests and shots.
- [Another open PR adds i18n keys] → all new keys are inside `imports.region`.

Open live checks: see "Live-check items" under "UI design".

## What later changes may rely on

For #594 (save the region as an image):

- The region is kept in page state as integer page pixels, also while a draft is open; `toFractions` gives the request rect.
- The lesson and part picker block works without an extraction: it takes a course and the preselected lesson and part ids.
- The setup row and every failure block have a place for a second button.
- A checkbox near "Save" goes into the `notice` slot of the draft's `EditorPane`.
- The save function has one point between the "Save" press (after checks and the in-flight guard) and the create call.
- The mode is offered with no extractor listed. Its crop request also answers 429 `RATE_LIMITED` (its own limit, `Retry-After` 30).

For #503 ("Convert by region"): link to `/teacher/imports/{importId}?n={n}&courseId={c}&lessonId={l}&partId={p}`. `n` opens the page; when the teacher starts the mode, `courseId` preselects the course (not again after a course was found gone: then none is chosen until the teacher chooses), and after a draft `lessonId` and `partId` preselect the pickers. The link does **not** start the mode; #503 may add that. URL writes of `n` keep the other parameters; links between the import list and the viewer carry only `courseId` and `lessonId`.

## Where each scenario is proven

Vitest proves what jsdom can (pointer capture stubbed, the box mocked, fake timers for announcements); Playwright only what needs a real browser. e2e runs only on `main` after the merge: few tests, import requests mocked, waiting for the state they read, no fixed sleep, no dependence on fonts or focus. The mouse drag uses `page.mouse` on `desktop-chromium`; two corners use `tap({position})` on the phones and `click({position})` on the desktop (a `click` event, which works in Playwright's WebKit); no synthetic `setPointerCapture`. The scroll lock is proven by the computed `touch-action`; a real finger drag is a live-check item.

| Scenario | Proof |
|---|---|
| R3-S13 | Vitest `pages/ImportPage.test.tsx` (changed: the button in the order) |
| R4-S1, R4-S5, R4-S6 | Vitest `pages/ImportRegion.test.tsx` |
| R4-S2, R4-S3, R4-S4 | Vitest `ui/RegionSelect.test.tsx`, with `ui/regionGeometry.test.ts` |
| R4-S7, R4-S8 | Playwright `e2e/importRegion.spec.ts` |
| R5-S1 to R5-S9 | Vitest `pages/ImportRegion.test.tsx` |
| R6-S1 to R6-S10 | Vitest `pages/ImportRegionDraft.test.tsx` |
| R6-S11 | Playwright `e2e/importRegion.spec.ts` |
| R7-S1 to R7-S8 | Vitest `pages/ImportRegionFailures.test.tsx` |

## UI design

### Screens touched

One: the page viewer `/teacher/imports/:importId`. No new route. The lesson page is not changed.

### Layout

64rem and wider, selecting: thumbnails | toolbar row (pager, "Select exercise" or "Done") above the image | setup column (type, course, "Get draft"), `--editor-column-min` wide when it fits; help and messages with it. The setup column is sticky while no draft is open, so its messages and "Get draft" stay in view beside a tall page; taller than the window it scrolls by itself, like the thumbnails.

```
selecting, >= 64rem
| thumbs | [< 1/3 >] [Done]          | Exercise type [Theory   v] |
|        | +----------------------+  | Course        [English  v] |
|        | |   +------o------+    |  | [Get draft]                |
|        | |   o             o    |  | help, messages             |
|        | |   +------o------+    |  |                            |
|        | +----------------------+  |                            |

draft, >= 64rem (thumbnails and pager hidden)
| image with the region (read-only) | Theory            (EditorPane)  |
| (scrolls with the document)       | Lesson [v]  Part [v]            |
|                                   | [suggestion banner]             |
|                                   | Title, text       (own scroll)  |
|                                   | [Save] [Discard] Not saved yet  |
```

360 px (all below 64rem): one column with `--space-group` gutters: back, title, [thumbnail strip, pager], "Done", image at full width, help, type, course, "Get draft"; with a draft: image, editor (`phone` view: head, lesson, part, banner, fields), footer above the tab bar. Buttons wrap; long Russian wraps; no horizontal scroll.

### States per screen

- Off: as #501, plus "Select exercise"; disabled with its reason for a page under 32 px.
- Loading: "Loading…" in the setup column. Load error: `ErrorWithRetry`.
- Empty: no types, no courses, no lessons, no part, each a muted text with its action.
- Selecting: nothing drawn (help); corner pending; region; region too small; field messages.
- Requesting: busy "Get draft", wait line, "Cancel"; the rest disabled.
- Failure: danger banner above the selects, "Try again" under it where the table gives one.
- Draft: editor; suggestion banner; save errors; footer banners; discard dialog.
- Saved: success banner "Item saved." with "Open the item" above the setup column (an always-rendered `StatusMessage`, so it is announced); no region. When the import is gone by the time of the 201, the same banner stands above the "not available" state, with focus on the heading.

### Copy

Keys under `imports.region` in `en.json` and `ru.json`; in Russian a one-letter word is followed by a non-breaking space.

| Key | en | ru |
|---|---|---|
| `start` / `done` | Select exercise / Done | Выделить упражнение / Готово |
| `surface` | Selection on page {{page}} | Выделение на странице {{page}} |
| `help` | Drag a rectangle or tap two opposite corners. Keyboard: arrows move, Shift and arrows resize, Enter goes on, Escape cancels. | Обведите прямоугольник или коснитесь двух противоположных углов. Клавиатура: стрелки двигают, Shift со стрелками меняет размер, Enter — дальше, Escape — отмена. |
| `secondCorner` | Now tap the opposite corner. | Теперь коснитесь противоположного угла. |
| `position` | Left {{x}}%, top {{y}}%, width {{width}}%, height {{height}}% | Слева {{x}}%, сверху {{y}}%, ширина {{width}}%, высота {{height}}% |
| `cleared` | Selection removed. | Выделение снято. |
| `needRegion` | Select a region first. | Сначала выделите область. |
| `tooSmall` | The region is too small. Make each side at least 32 pixels of the page. | Область слишком мала. Каждая сторона — не меньше 32 пикселей страницы. |
| `pageTooSmall` | This page is too small to select from. | Страница слишком мала для выделения. |
| `type` / `chooseType` / `typeRequired` | Exercise type / Choose a type… / Choose a type. | Тип упражнения / Выберите тип… / Выберите тип. |
| `course` | Course | Курс |
| `noTypes` | No exercise types can be read from a page yet. | Пока ни один тип упражнения нельзя распознать со страницы. |
| `noCourses` / `toCourses` | You have no courses yet. Create one first. / Go to courses | У вас пока нет курсов. Сначала создайте курс. / К курсам |
| `loadFailed` | The exercise types and courses could not be loaded. | Не удалось загрузить типы упражнений и курсы. |
| `get` / `getting` | Get draft / Reading the region… | Получить черновик / Распознавание… |
| `wait` / `cancel` | This can take up to two minutes. / Cancel | Это может занять до двух минут. / Отмена |
| `canceled` / `ready` | Request canceled. / The draft is ready. | Запрос отменён. / Черновик готов. |
| `suggested` | The model proposed the answers. Check them before you save. | Ответы предложила модель. Проверьте их перед сохранением. |
| `noPart` / `addPart` | This lesson has no parts. / Add a part in the lesson | В этом уроке нет частей. / Добавить часть в уроке |
| `addLesson` / `checkAgain` | Add a lesson in the course / Check again | Добавить урок в курс / Проверить снова |
| `saved` / `open` | Item saved. / Open the item | Элемент сохранён. / Открыть элемент |
| `maybeSaved` / `openLesson` | The item may have been saved. Check the lesson before you save again. / Open the lesson | Элемент мог сохраниться. Проверьте урок, прежде чем сохранять снова. / Открыть урок |
| `discardBody` | The draft is not saved and will be lost. | Черновик не сохранён и будет потерян. |
| `leaveSavingBody` | The item is being saved and may already be in the lesson. | Элемент сохраняется и, возможно, уже есть в уроке. |
| `errors.NOTHING_RECOGNISED` | Nothing was recognised in the region. Change the region. | В области ничего не распознано. Измените область. |
| `errors.NOT_THIS_TYPE` | The region is not an exercise of this type. Choose another type or change the region. | В области не упражнение этого типа. Выберите другой тип или измените область. |
| `errors.EXTRACTION_INVALID` | The draft could not be made from this region. Try again, choose another type or select a smaller region. | Не удалось составить черновик по этой области. Повторите, выберите другой тип или выделите область поменьше. |
| `errors.LLM_UNAVAILABLE` | Recognition is not available right now. Try again later. | Распознавание сейчас недоступно. Повторите позже. |
| `errors.LLM_LIMIT_REACHED` | You have used today's recognition limit. Try again tomorrow. | Дневной лимит распознавания исчерпан. Повторите завтра. |
| `errors.LLM_BUDGET_EXHAUSTED` | The service has used its recognition limit for today. Try again tomorrow. | Общий дневной лимит распознавания исчерпан. Повторите завтра. |
| `errors.RATE_LIMITED` | Two requests are still running; a canceled one counts until it ends. Try again in a minute. | Два запроса ещё выполняются; отменённый тоже учитывается, пока не завершится. Повторите через минуту. |
| `errors.LLM_TIMEOUT` | Recognition took too long. Try again or select a smaller region. | Распознавание заняло слишком много времени. Повторите или выделите область поменьше. |
| `errors.generic` | The draft could not be made. Try again. | Не удалось получить черновик. Повторите попытку. |
| `errors.PAGE_UNREADABLE` | This page cannot be read. Upload the file again. | Эту страницу не удаётся прочитать. Загрузите файл заново. |
| `errors.network` | The connection was lost. Try again. | Соединение потеряно. Повторите попытку. |
| `errors.UNKNOWN_TYPE` | This type is no longer available. Choose another. | Этот тип больше не доступен. Выберите другой. |
| `errors.notReady` | This file is not ready yet. Try again in a moment. | Файл ещё не готов. Повторите чуть позже. |

Reused: `items.moveTo.lesson`, `.part`, `.chooseLesson`, `.choosePart`, `.lessonRequired`, `.partRequired`, `.noLessons`, `.targetGone`, `.loadFailed`; `coursePicker.placeholder`, `.required`, `.gone`; `items.draft.notSaved`; `items.discard.title`, `.cancel`, `.confirm`; `imports.backToList`; `ui.tryAgain`, `ui.loading`; `content.opensInNewTab` (hidden text of the three new-tab links).

### A11y

- Focus order in the mode: way back, thumbnails, pager, "Done", the selection surface, type, course, "Get draft". The image area group is no tab stop.
- Keyboard: R4-S4. Without dragging: two corners (WCAG 2.5.7).
- One `LiveStatus` for position (500 ms after the last key, at pointer release, nothing during a drag), corner, cleared, canceled, ready; with `suggested`, `ready` followed by the `suggested` text, since a banner mounted with its text is not announced. Success and neutral banners `role="status"`, failures `role="alert"` in a focusable wrapper.
- Named focus targets: "Cancel" when a request starts; "Get draft" after Cancel and Discard; the editor heading when a draft opens; the alert after a failure (unless focus moved elsewhere); the surface after Save and after a refused region; "Select exercise" after Escape or "Done"; after a failed Save the first invalid field or select, else "Save"; after "Check again" or the pickers' "Try again" the select that appeared, else "Check again" or "Try again", else the editor heading. Focus the person has moved elsewhere is left alone.
- Draft fields, option texts and course names carry the course's content language as `lang`.
- Targets: `--control-height`; handle hit area 24 CSS px for a mouse, 44 for touch.

### Components and tokens

New: `ui/RegionSelect`, `ui/regionGeometry.ts`, the setup and save block components. Reused: `PageViewer`, `PageImage`, `Button`, `ButtonRow`, `Select`, `StatusMessage`, `LiveStatus`, `EditorPane`, `DiscardChangesDialog`, `TextLink`, `ErrorWithRetry`. No new token: stroke `--color-accent` and `--border-width-strong` over a `--color-surface` halo, handles `r: var(--space-inline)`, focus `--color-focus-ring` at `--focus-offset`.

### Visual plan

Density: that of the builder editor.

**Viewer, mode off.** As #501, plus secondary "Select exercise" in the toolbar row beside the pager; the page stays primary.

**Mode on, nothing or a region drawn (>= 64rem).** Hierarchy: 1 the page with its region; 2 type, course and primary "Get draft"; 3 help line (muted, `--text-small`). Layout: thumbnails | toolbar and image | setup column. Region: SVG over the image; accent stroke over a wider surface halo; no dimming. Handles: 8 dots, surface fill, accent stroke. Image cursor: crosshair.

**Request running.** "Get draft" busy "Reading the region…" (width reserved), wait line, secondary "Cancel"; "Done" and selects disabled, overlay takes no input, presses on thumbnails and pager are ignored (no new disabled look); region stays.

**Failure.** Danger banner above the selects (`role="alert"`, focused), "Try again" secondary under it where the table gives one.

**Draft open (>= 64rem).** Hierarchy: 1 editor and its "Save"; 2 the source image with the region (read-only, no handles); 3 lesson and part selects. Layout: two equal columns, image | `EditorPane` (sticky pane, left divider; see "Draft layout"). Thumbnails, pager, mode setup hidden. Lesson and part selects and, under them, the neutral suggestion banner in `notice`, under the editor's head. Footer: "Save", "Discard", "Not saved yet" (unchanged component); "Open the lesson" under the banner of an unknown outcome.

**Saved.** Success banner "Item saved." with "Open the item" above the setup column; mode on, no region.

**Narrow (< 64rem, 360).** One column as under "Layout".

**Empty and load states.** "Loading…" in the setup column; load error `ErrorWithRetry`; no types, no courses, no part, no lessons as muted text with their link.

### Live-check items

- `/teacher/imports/<id>`, teacher, en, real phone (iOS Safari and Android Chrome) 360 px: draw, move, resize by finger; page does not scroll inside the image; pinch zooms; "Done" restores scrolling. Reason: real touch.
- Same, landscape phone: a tall page can still be left or panned. Reason: viewport.
- Same, teacher, en, 1280 px then window resized and 200% zoom: region stays on the same content. Reason: resize.
- Same, teacher, en, about 900 px: stacked editor, footer above the tab bar, no horizontal scroll. Reason: width not shot.
- Same, teacher, en, keyboard only and VoiceOver: arrows reach the surface, announcements after a pause, Escape twice. Reason: screen reader.
- Same, teacher, ru, 360 and 1280 px: help, failure texts, footer wrap. Reason: locale not shot.
- `/teacher/imports/<id>`, teacher, en, 1280 px, mode on: "Loading…" in the setup column (slow network); no types (server with no extractor listed); no courses (teacher account without a course). Reason: same layout as a shot state, not shot.
- Same, draft open: a course with no lesson (link and "Check again"); the course deleted in another tab, then "Save" (course gone). Reason: same layout as `region-no-part` and `region-part-full`.
- Same, teacher, en, 1280 px wide and about 400 px high, mode on: the setup column stays in view and scrolls by itself; from "Get draft", PageDown reaches the help. Reason: window height not shot.
- Same, draft open, the import deleted in another tab, then "Save": "Item saved." with its link stands above "This file is not available". Reason: state not shot.
- One real region by hand through the #1126 bridge with a self-drawn page on the local stack: draft, save, open the item. Reason: real provider path. An extra check, not a gate; no paid provider and no key.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "one primary per group. Secondary: surface fill, control border. Quiet: transparent, text colour, hover fill." (design-code.md#Buttons, icons and tooltips)
- "The accent is for actions and place, never for status." (design-code.md#Colour)
- "Status is never colour alone" (design-code.md#Direction); "The 3px bar is reserved for these two meanings" (design-code.md#Direction)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used." (design-code.md#States)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... and its width does not change" ; "Page loading is the text "Loading…"" (design-code.md#States)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action" (design-code.md#States)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`." ; "the retry button sits below it at its own width" (design-code.md#Components/Banner)
- "The safe choice comes first" (design-code.md#Components/Dialog)
- "Editor footer: "Save" (primary), "Discard" (secondary) and a status note" (design-code.md#Components/Builder)
- "Wide is `64rem` and up (rail); narrow is below" ; "At 360 every page fits without horizontal scroll" (design-code.md#Layout and screens)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" ; "nothing is restored when the person moved focus to another control during the request" (design-code.md#Accessibility)
- "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with `scroll-padding-bottom`" (design-code.md#Accessibility)
- "UI copy is neutral, sentence case, second person, no apologies" (design-code.md#Copy and languages); "A message says what happened and how to fix it." (project-rules.md#Resolved conflicts, C10)
- "Busy label on a button is a noun" («Сохранение…»); action buttons are infinitives; "In Russian copy a one-letter word is followed by a non-breaking space" (design-code.md#Copy and languages)
- "Content blocks in a lesson carry the course's `lang`" (design-code.md#Accessibility)
- "`.ts` and `.tsx` files have no inline styles" ; "pages ... import no CSS and set no `className`" ; "Reuse an existing token first" (project-rules.md#Base rules, #Resolved conflicts C3)
- "Any action that requires dragging must have a single-pointer alternative" (accessibility.md#Operable)
- "Drag/swipe/pinch/path gestures need tap/click and keyboard alternatives unless essential" ; "During drag: disable text selection" (checklist.md#Rules)
- "Clear drag state on `pointercancel`, on `lostpointercapture` and on window `blur`; set `touch-action` on a surface driven by pointer events" (checklist.md#Rules)
- "Interactive targets must be at least 24 × 24 CSS pixels" ; controls take `--control-height` (accessibility.md#Operable; project-rules.md C9, C18)
- "UI components and graphics (borders, focus indicators, icons) | 3:1" (accessibility.md#Perceivable)
- "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Robust)
- "Warn before navigation with unsaved changes" (checklist.md#Rules)
- "work kept when something fails (no wiped form)" (critique-rubric.md#Nielsen's 10 heuristics)
- "Is there one clearly primary element per screen" ; "Do empty, loading and error states keep the layout steady, with no jumps?" (visual-criteria.md#1. Hierarchy, #6. Density)

### Shot list

Desktop 1280x800, pages and texts drawn and invented by us.

| Shot | Reason |
|---|---|
| `region-mode`: viewer with a drawn region, type and course chosen | the main state of the mode |
| `region-draft`: draft beside the page, lesson and part chosen | the new layout, checks D1 |
| `region-draft-suggested` (mocked gap-fill): with the banner | the only look of `suggested` |
| `region-saved`: success banner with the link | the end of the flow |
| crop `viewer-toolbar` before and after | the new button |
| crop `region-busy` | busy button, wait line, "Cancel" |
| crop `region-too-small` | message with the drawn region |
| crop `region-second-corner` | corner mark |
| crops `region-error-retry` (timeout) and `region-error-no-retry` (daily limit) | the two failure layouts |
| crop `region-error-page-unreadable` | the only failure with a link in the banner |
| crop `region-no-part` | link and "Check again" |
| crop `region-discard-dialog` | the question before a loss |
| crop `region-part-full` (mocked 409) | banner in the footer |
| crop `region-focus` | focus ring on the selection |
| crop `region-fields-missing` | the three field messages |
| crop `region-page-too-small` | disabled "Select exercise" with its reason |
| crop `region-setup-error` | setup column load error |
| crop `region-picker-error` | lessons and parts load error in the editor |
| crop `region-maybe-saved` (mocked 500) | message with "Open the lesson" |
