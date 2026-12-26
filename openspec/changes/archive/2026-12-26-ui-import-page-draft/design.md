# Design

## Context

See `proposal.md`. On `main`:

- `pages/ImportPage.tsx` holds the viewer: the import read, `selecting` (the region mode), region, type and course picks, `announcement` with one `LiveStatus`, the toolbar (pager, "Select exercise") and the `aside` column (draft, or the mode's setup).
- `ui/PageThumbnails.tsx` has a `mark?(n)` slot after each thumbnail button. `ui/PageViewer.tsx` shows thumbnails, toolbar, area and `aside`; from 64rem the aside is sticky and scrolls itself.
- `pages/useDraftPlace.ts` holds the lesson and part choice and takes the address only until its first `open()`. `pages/useRegionLists.ts` reads types and courses once, when the mode first opens. `pages/usePolling.ts` has `{ intervalMs, now }`.
- `ui/AppFrame.tsx` focuses the h1 on a link to the same path with another query, except on REPLACE.

Contract (#443, `content-import` R14-R16):

- `POST /api/teacher/imports/{id}/draft` `{courseId, lessonId, pages}`: 202 `{draftId}`; 400, 404, 409 `IMPORT_NOT_READY`, `DRAFT_RUNNING` (one queued or running draft per lesson), `PAGE_ALREADY_DRAFTED`.
- `GET .../drafts`: `{drafts: [{draftId, courseId, lessonId, status, createdAt}] newest first, draftedPages}`.
- `GET .../drafts/{draftId}`: `{status, pages: [{n, status, partId, items: {saved, asImage, failed}, imageItemIds, failureCode}]}`. Draft `queued|running|done|failed|cancelled`, page `pending|running|done|failed`.
- `DELETE .../drafts/{draftId}`: 204, also when repeated or ended.
- `items.saved` counts the items that are not images, `asImage` the image items, `failed` the blocks not saved (`PageSaver`).
- A `failed` page has a `partId` only for `LIBRARY_FULL`. A lesson holds 20 parts and a draft 40 pages; neither limit is in a response.

## Goals / Non-Goals

**Goals:** no page added twice by the page's own doing; the panel never claims what it does not know (a running page after Stop).

**Non-Goals:** a general multi-draft view; a client timeout; keeping the selection, the panel's "Close" or the held lesson choice across a reload.

## Decisions

No new dependency and no Flyway migration. No page text, course or lesson title or draft content is written to the console or browser storage, or sent anywhere but the app's own API.

### Files and hooks

| File | Change |
|---|---|
| `api/pageDrafts.ts` (new) | `startPageDraft`, `listPageDrafts`, `getPageDraft`, `cancelPageDraft` with shape checks; `MAX_DRAFT_PAGES = 40` |
| `pages/usePageDrafts.ts` (new) | the list, `draftedPages`, the shown draft and its read, following, start with the lookup, stop, close, titles |
| `pages/useLessonTarget.ts` (new) | courses and lessons of the dialog: preselection, only option, `partCount`, retry, reread after a 404 |
| `pages/ImportPagesDialog.tsx` (new) | `Dialog` with the two selects, the notice and the request errors |
| `ui/PageDraftPanel.tsx` + `.module.css` (new) | the panel: heading, progress, banners, rows (folded below 64rem), links |
| `pages/pageDraftMessages.ts` (new) | failure code to key, row state from draft and page status |
| `pages/ImportPage.tsx` | the toolbar button, the select mode, the `mark` slot, the panel's place, `select=1`, focus and announcements |
| `pages/useDraftPlace.ts` | `forget()`: drops the held choice and in-flight list reads, so the next `open()` takes the address |
| `ui/PageThumbnails.module.css` | the slot centres its mark; below 64rem the slot grows to the badge's width and the strip scrolls; the badge neither wraps nor is clipped (no `wrapLabelOnNarrow`). From 64rem the column (`--thumbnail-width`) holds it |
| `i18n/en.json`, `ru.json`, `busyLabels.test.ts` | the keys below; the two busy labels join `BUSY_KEYS` |

A panel with its own style lives in `ui/`; pages import no CSS. Alternative: the state inside `ImportPage.tsx`; rejected, the page is already long and the draft outlives the select mode and the dialog.

### Which draft is shown

`usePageDrafts` reads the list once when the import is `ready` (never before: a draft cannot exist). It shows the first `queued` or `running` draft of the list, else the first one. The shown id then stays: a later list read updates marks, not the panel. One exception: a running draft found by the lookup after a 409 (`DRAFT_RUNNING` or `PAGE_ALREADY_DRAFTED`) of this tab's press becomes the shown one when the dialog is closed, also over an ended result, since the teacher has just been told of it; found after any other failure, it does not replace an ended result. "Close" drops it and remembers it as closed; the only draft that may take its place is a `queued` or `running` one of the last list read that is not the closed one. A start, or a lookup that finds a draft, sets a new id. Course and lesson titles (`listCourses`, `listLessons`) are read only when there is a draft to show, and not after a start, which already has them from the dialog.

A shown `cancelled` draft counts as active until its own read says that no page is `running`, so "Add pages to a lesson" does not open in the gap; until that read the button has no reason.

### When following ends

`usePolling(follow, read, { now: true })`. `follow` is true while there is a shown id and its read is missing, or `queued`/`running`, or `cancelled` with a page `running`. It becomes false when the draft ends (then the list is read once more, for the marks), and the hook's cleanup stops it when the page is left or the import is gone. A read's answer is taken only when its draft id is still the shown one and the page is mounted (an `AbortController` as the import read has). A failed read is swallowed and keeps what is shown. A 404 calls `readImportAgain`: gone, the viewer shows "not available"; still there, the panel closes as "Close" does (focus moves only if the panel held it) and the list is read again.

Each draft read also corrects the held `draftedPages` for the pages of that draft (a released page leaves it, a page with a `partId` stays), so a failed or unstarted page is selectable again without a list read; a list read replaces the set.

### Stop

After the 204 the hook reads the draft itself (`usePolling` gives no read at once while `follow` stays true). The banner, the running page's number and the focus come from that read; until a read succeeds the button stays "Stopping…" and the 3 s reading goes on. If the read says `done` or `failed`, that result is shown, not "Stopped". An answer of a read sent before the DELETE is ignored (a counter of the reads). A 204 alone says nothing: it also answers for an ended draft.

### The lost answer and a second press

A guard ref and the busy button let one start run at a time, and the dialog cannot be closed while it runs (`Dialog busy`). The hook keeps the draft ids it knew when the press was made. After a network failure, a 5xx, an unreadable 202, `DRAFT_RUNNING` or `PAGE_ALREADY_DRAFTED` it reads the list, then each draft whose id was not known and whose `lessonId` is the chosen one (`GET .../drafts/{draftId}`). One whose pages are exactly the chosen ones is this press, whatever its status; `draftedPages` is not used for this, since a page that failed with nothing saved is released. If a read fails, the message of the failure stays, except that `PAGE_ALREADY_DRAFTED` with a failed list read shows `errors.start`: nothing was unticked, so its own text would be false. A second press cannot add a page twice: while the first draft holds the lesson or the pages the server refuses it, and the refusal goes through the same lookup. A first draft that has already ended with a page unsaved releases that page, and drafting it again is then correct.

### 409 for pages already drafted

Not this press: the list's `draftedPages` replaces the marks and the taken pages leave the selection. With pages left ticked the dialog stays, shows the message, and focus returns to "Add pages" (the button was natively disabled while busy, so it is focused again by an effect). With none left, the dialog and the mode close (with another tab's running draft in the list, that draft is shown and its heading focused instead), the same message goes to the `LiveStatus`, and focus goes to "Add pages to a lesson", or to the page area when that is disabled.

A 404 reads the import (`readImportAgain`; gone ends the dialog and mode as `unavailable` ends the region mode), else `useLessonTarget` reads courses and lessons again, clears what is gone and the dialog shows `items.moveTo.targetGone`. `IMPORT_NOT_READY` shows its text; any other refusal `errors.start`.

### `select=1`

The link is `?n={page}&courseId={c}&lessonId={l}&partId={p}&select=1`, a real `href`. A plain primary click is taken over (`preventDefault`, `navigate` with `replace`); REPLACE moves no focus in `AppFrame`. Modified clicks and new tabs load the address as usual.

An effect of the viewer consumes the parameter once the import answer is there: `ready`, or `failed` or gone; while `processing` it waits. It removes `select` with one `setSearchParams(…, { replace: true })` call; a wrong `n` is removed in that same call (two calls in one commit would overwrite each other), in place of the existing wrong-page write. It starts the mode only when the import is ready, `n` is right, the page is not too small (`tooSmall`, the guard of "Select exercise", whose visible reason says why) and neither the mode nor a draft is open. Starting it does what "Select exercise" does (`clearSaved`, `setSelecting(true)`), and also: ends the page-select mode, `setPickedCourse(courseId of the address)`, `setCourseLost(false)`, `regionDraft.place.forget()`, and `setFocusOn({ to: 'surface' })`, which already falls back to the page area while the image is not there.

A course, lesson or part of the address that is not there falls under the rules of R5-S4 and R6. Nothing restarts the mode after "Done", since the parameter is gone. The address now keeps the drafted course and lesson, so "Back to imports" and "Back to the lesson" lead there.

The region mode already open with unsaved work: the panel, and so the link, is not rendered in the mode (image form included) or with an open draft, so the link cannot be pressed over unsaved work. `select=1` that arrives by Back or Forward while the mode is open is only removed; course, lesson, part, region and draft stay, and `useRegionLeave` is not touched. An address with another `n` changes the page, and with it the region, as any address change did before; the link itself leaves no history entry with `select=1`.

### The held picture and the image items

`useRegionImage` knows only the file cropped from the current region since the page was loaded, not the image items a page draft made. The region mode started by "Convert by region" is for the exercise: "Save as image", or the draft's checkbox, would add a second picture beside the kept one. The checkbox is unchecked by default. No new text.

### One failed page beside added ones

Each failed row carries its own text (`pageDraftMessages`), also when two rows have the same code; no banner sums them up. A `failed` draft has one danger banner with the code of its last page; pages without a part that carry it read "Not added" with no text; earlier failures keep theirs. A `LIBRARY_FULL` page with a `partId` reads "Added" with its counts and the library text. An unknown code reads as `IMPORT_DRAFT_FAILED`.

Row state: `running` "Reading"; `pending` "Waiting" while the draft is `queued` or `running`, else "Not added"; `done` or a `partId` "Added"; `failed` without a `partId` "Failed", or "Not added" as above.

### Thumbnail marks, keys and counts

Marks under the thumbnails:

| State | Mark |
|---|---|
| page of the shown draft while it is active (also stopped with a page running) | "Waiting", "Reading", "Added" or "Failed", as its row; a page a stop left unstarted has none |
| after the draft ended | "Added" for a page in `draftedPages`; a failed or not added page has none, the panel says why |
| page of an earlier draft (in `draftedPages`) | "Added" |
| select mode | "Added" or a checkbox, never both |

Unstarted pages of a stopped draft lose their mark at once; they can be ticked once the running page has ended and the mode can be entered.

In the select mode Left and Right change the page as in the viewer; only the region mode turns them off.

`{{items}}` of `counts` is `items.saved` (images not included), `{{images}}` `asImage`, `{{failed}}` `failed`; the summary banner shows `counts` with the sums over the pages.

### A lesson that is gone

The lesson is gone when its course is not in the course list, it is not in the lesson list (or that list answers 404), or a page failed `LESSON_DELETED`. The panel then has the heading "Added pages", the line of `LESSON_DELETED` and no links. Any other failed title read gives the same heading and keeps the links. When the stopped-early alert reads the `LESSON_DELETED` text, the neutral line is not shown: it is said once. The `summary` banner of a `done` draft is then neutral, and a draft stopped by the teacher shows neither `stopped` nor `stillReading`, since nothing stays in a deleted lesson.

### Focus

| Event | Focus |
|---|---|
| enter the select mode | "Choose a lesson" (the pressed button is gone); the checkboxes come before it in tab order |
| "Cancel" of the mode | "Add pages to a lesson" |
| dialog "Cancel" | its opener (`returnFocusTo`) |
| drafts "Try again" succeeds | "Add pages to a lesson", else the page area |
| "Add pages" with a missing course or lesson, or a full lesson | the first such select, described by its message |
| dialog "Try again" or "Check again" succeeds | the select that appeared |
| "Choose a lesson" with none ticked | stays; the button is described by the error line |
| a 404 closes the panel while it holds focus | "Add pages to a lesson", else the page area |
| 202, or a found draft of this press | the panel heading: the dialog gets no `returnFocusTo` and the page focuses the heading after the dialog's cleanup |
| dialog closed and another tab's draft found by the lookup is shown | the panel heading; the mode ends |
| "Stop adding pages": the read after the 204 succeeds (stopped, `done` or `failed`) | the panel heading |
| stop fails | stays on the button (`ariaDisabled` while busy, not native `disabled`) |
| draft ends by itself | unmoved, except from "Stop adding pages" to the heading |
| "Close" | "Add pages to a lesson", else the page area |
| "Convert by region" | the selection, else the page area |

In every row where a request runs first, focus the teacher moved to another control meanwhile stays there.

### One live region

The page keeps its one `LiveStatus` (`announcement`). The panel is not a live region except its end banner.

| Event | What is said |
|---|---|
| a draft is started or found by the press | `imports.pages.running`, by `LiveStatus` |
| the finished count (`done` or `failed`) rises and the draft goes on | `imports.pages.processed`, one message per read |
| unchanged read, failed read, state found on load | nothing |
| `done`, or stopped | the panel's `StatusMessage` (its status region is mounted with the panel); `LiveStatus` is emptied |
| draft `failed` | the panel's alert; `LiveStatus` is emptied |
| pages all taken (409) | `imports.pages.errors.PAGE_ALREADY_DRAFTED`, by `LiveStatus` |
| "Choose a lesson" with none ticked | `imports.pages.none`, by `LiveStatus` |
| anything while the panel is hidden | nothing |

A failed draft found on load is an alert mounted with its text and is said once.

### Strings and `lang`

All new strings are in `en` and `ru` (table below). Course and lesson titles carry the course content language (`targetLanguage ?? instructionLanguage`) as `lang`: in the dialog's options (`optionLang`) and around the title inside the panel heading.

## UI design

### Screens touched

`/teacher/imports/<id>`: toolbar, thumbnail strip, one dialog, one panel. No new route. The region mode reached by "Convert by region" is unchanged.

### Layout (desktop and 360 px)

Select mode, >= 64rem:

```
| thumb [x]   | [< 2/8 >] Selected: 3  [Select all] [Choose a lesson] [Cancel] |
| thumb Added | page image                                                    |
| thumb [ ]   |                                                               |
```

Panel running, >= 64rem (aside column):

```
| thumbs | [< 2/8 >] [Select exercise]     | Adding pages to “Present Simple”      |
|        | [Add pages to a lesson] reason  | [=====-------] Pages processed: 2 of 5 |
|        | page image                      | [Stop adding pages]                   |
|        |                                 | Page 1  [v Added]                     |
|        |                                 |   Items: 3, as images: 1, not saved: 0 |
|        |                                 | Page 2  [! Failed]                    |
|        |                                 |   Recognition took too long. ...      |
|        |                                 | Page 3  [i Reading]                   |
|        |                                 | Page 4  [i Waiting]                   |
```

360 px: the panel stands above the viewer (heading, bar, stop or summary and links visible; rows behind a "Pages" button). Then the strip with the mark under each thumbnail, the toolbar wrapping, the image. The dialog stacks its buttons. No horizontal scroll with the long Russian texts.

### States per screen

| State | Toolbar and strip | Dialog | Panel |
|---|---|---|---|
| Empty | no page left: button disabled with `allAdded` | no courses: `noCourses` and link; no lessons: `noLessons`, `addLesson` link (new tab), "Check again" | no draft: none |
| Loading | button disabled while the list is read | "Loading…" in the selects | none until the first draft read; after a start "Waiting to start…" |
| Error | drafts load: `ErrorWithRetry` above the viewer; `none` under the row | field errors; `lessonFull`; request banner above the foot; course or lesson load with "Try again" | `stop` failure banner; failed rows; stopped-early banner |
| Disabled | see "The disabled button"; other checkboxes at 40 | while starting: selects, "Cancel", close | "Stop adding pages" aria-disabled while stopping |
| Busy | none | "Starting…" | "Stopping…" (width reserved) |
| Success | badges | closes | summary banner, links |

### The disabled button

"Add pages to a lesson" takes the first state that holds; the import not ready has no button.

| Order | State | Button | Reason beside it |
|---|---|---|---|
| 1 | the list not read, or the shown draft `cancelled` and not read yet | disabled | none |
| 2 | the list failed | disabled | none (the alert above says it) |
| 3 | the shown draft active | disabled | `running`; `busyPage` for a `cancelled` one with a running page |
| 4 | every page drafted | disabled | `allAdded` |
| 5 | else | enabled | none |

### Copy (i18n keys and text)

Under `imports.pages`, next to `imports.region`; no key is reordered. In `ru` a one-letter word is followed by a non-breaking space.

| Key | en | ru |
|---|---|---|
| `start` | Add pages to a lesson | Добавить страницы в урок |
| `running` | Pages of this file are being added. | Страницы этого файла добавляются. |
| `busyPage` | Page {{n}} is still being read. | Страница {{n}} ещё читается. |
| `allAdded` | All pages are already added. | Все страницы уже добавлены. |
| `check` | Add page {{n}} | Добавить страницу {{n}} |
| `selected` | Selected: {{selected}} | Выбрано: {{selected}} |
| `selectAll` | Select all | Выбрать все |
| `clear` | Clear | Снять всё |
| `choose` | Choose a lesson | Выбрать урок |
| `cancel` | Cancel | Отмена |
| `none` | Select at least one page. | Выберите хотя бы одну страницу. |
| `limit` | Up to 40 pages at a time. | Не более 40 страниц за раз. |
| `dialogTitle` | Add pages to a lesson | Добавить страницы в урок |
| `submit` | Add pages | Добавить |
| `submitting` | Starting… | Запуск… |
| `notice` | Students who can open this lesson see each page as soon as it is added. Exercises that could not be read are added as images, which can show printed answers. | Ученики, которым открыт урок, видят каждую страницу сразу после добавления. Упражнения, которые не удалось распознать, добавляются картинками, на них могут быть напечатаны ответы. |
| `lessonFull` | This lesson already has 20 parts. Choose another lesson. | В этом уроке уже 20 частей. Выберите другой урок. |
| `room_one` | This lesson has room for {{count, number}} more part. Later pages will not be added. | В уроке есть место ещё для {{count, number}} части. Остальные страницы не добавятся. |
| `room_few` (ru) | | В уроке есть место ещё для {{count, number}} частей. Остальные страницы не добавятся. |
| `room_many` (ru) | | В уроке есть место ещё для {{count, number}} частей. Остальные страницы не добавятся. |
| `room_other` | This lesson has room for {{count, number}} more parts. Later pages will not be added. | В уроке есть место ещё для {{count, number}} части. Остальные страницы не добавятся. |
| `title` | Adding pages to “{{lesson}}” | Добавление страниц в урок «{{lesson}}» |
| `titleEnded` | Pages for “{{lesson}}” | Страницы для урока «{{lesson}}» |
| `titleNoLesson` | Added pages | Добавленные страницы |
| `rows` | Pages | Страницы |
| `processed` | Pages processed: {{done}} of {{total}} | Обработано страниц: {{done}} из {{total}} |
| `queued` | Waiting to start… | Ожидает начала… |
| `status.pending` | Waiting | Ожидает |
| `status.running` | Reading | Читается |
| `status.done` | Added | Добавлена |
| `status.failed` | Failed | Ошибка |
| `status.notAdded` | Not added | Не добавлена |
| `counts` | Items: {{items}}, as images: {{images}}, not saved: {{failed}} | Элементов: {{items}}, картинками: {{images}}, не сохранено: {{failed}} |
| `stop` | Stop adding pages | Остановить |
| `stopping` | Stopping… | Остановка… |
| `stopped` | Stopped. Added pages stay in the lesson. | Остановлено. Добавленные страницы остаются в уроке. |
| `stillReading` | Page {{n}} is still being read and may still be added. | Страница {{n}} ещё читается и, возможно, добавится. |
| `summary` | Pages added: {{done}} of {{total}}. | Добавлено страниц: {{done}} из {{total}}. |
| `checkItems` | Check the new items and their answers before students use them. | Проверьте новые элементы и ответы до того, как с ними начнут работать ученики. |
| `images` | Page {{n}}: images: {{images}} | Страница {{n}}: картинок: {{images}} |
| `convert` | Convert by region | Разобрать по областям |
| `convertName` | Convert by region: page {{n}} | Разобрать по областям: страница {{n}} |
| `deleteImage` | Delete the image in the lesson after you save the new item. | Удалите картинку в уроке, когда сохраните новый элемент. |
| `close` | Close | Закрыть |
| `loadFailed` | The added pages could not be loaded. | Не удалось загрузить добавленные страницы. |
| `errors.DRAFT_RUNNING` | Pages are already being added to this lesson. Wait until that ends or choose another lesson. | В этот урок уже добавляются страницы. Дождитесь окончания или выберите другой урок. |
| `errors.PAGE_ALREADY_DRAFTED` | Some pages are already added and are no longer selected. | Некоторые страницы уже добавлены и больше не выбраны. |
| `errors.start` | The pages could not be added. Try again. | Не удалось добавить страницы. Повторите попытку. |
| `errors.stop` | Could not stop. Try again. | Не удалось остановить. Повторите попытку. |
| `failure.LESSON_FULL` | The lesson has 20 parts. Add the remaining pages to another lesson. | В уроке 20 частей. Добавьте остальные страницы в другой урок. |
| `failure.LIBRARY_FULL` | Your library is full, so not everything was saved. Delete items with files you do not need; the space is freed later, not at once. Then add what is missing with “Select exercise”. | Библиотека заполнена, поэтому сохранено не всё. Удалите элементы с ненужными файлами; место освободится позже, не сразу. Затем добавьте недостающее через «Выделить упражнение». |
| `failure.LLM_TIMEOUT` | Recognition took too long. Add the page again. | Распознавание заняло слишком много времени. Добавьте страницу ещё раз. |
| `failure.LLM_PROVIDER_ERROR` | Recognition failed. Add the page again or select exercises by region. | Распознавание не удалось. Добавьте страницу ещё раз или выделите упражнения по областям. |
| `failure.LAYOUT_INVALID` | This page is too small to be read. | Эта страница слишком мала для распознавания. |
| `failure.LESSON_DELETED` | The lesson no longer exists. | Урок больше не существует. |
| `failure.TEACHER_INACTIVE` | Adding stopped because the account was deactivated. Add the pages again. | Добавление остановлено: учётная запись была деактивирована. Добавьте страницы ещё раз. |
| `failure.IMPORT_DRAFT_FAILED` | The page could not be added. Try again. | Не удалось добавить страницу. Повторите попытку. |

Existing keys used as they are:

| Use | Key |
|---|---|
| page codes `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED`, `LLM_UNAVAILABLE`, `PAGE_UNREADABLE` | `imports.region.errors.LLM_LIMIT_REACHED`, `imports.region.errors.LLM_BUDGET_EXHAUSTED`, `imports.region.errors.LLM_UNAVAILABLE`, `imports.region.errors.PAGE_UNREADABLE` |
| 409 `IMPORT_NOT_READY` | `imports.region.errors.notReady` |
| 404 with a choice gone | `items.moveTo.targetGone` |
| course select | `imports.region.course`, `coursePicker.placeholder`, `coursePicker.required`, `coursePicker.gone`, `coursePicker.loadFailed` |
| lesson select | `items.moveTo.lesson`, `items.moveTo.chooseLesson`, `items.moveTo.lessonRequired`, `items.moveTo.noLessons`, `items.moveTo.loadFailed` |
| no course, no lesson | `imports.region.noCourses`, `imports.region.toCourses`, `imports.region.addLesson`, `imports.region.checkAgain` |
| loading, retry | `ui.loading`, `ui.tryAgain` |
| row number | `imports.viewer.page` |
| lesson link | `imports.region.openLesson` |

### A11y (focus order, keyboard, aria-*)

- Tab order: back link, thumbnails (button, then its checkbox or badge), pager, toolbar buttons, page area, panel. Below 64rem the panel precedes the viewer. Focus targets: the table under "Focus".
- Checkboxes are native, bare `Choice` with `aria-label` `check`. No own key handler; Escape does not leave the select mode; Left and Right change the page as in the viewer.
- While the error line `none` shows, "Choose a lesson" has it as `aria-describedby`; a dialog select with a message is described by it.
- The disabled button names its reason by `aria-describedby`. The panel heading is an h2 with `tabindex="-1"`. Rows are a list; a status is icon and word. The disclosure has `aria-expanded` and `aria-controls`. The progress bar is named by the `processed` text.
- Success and neutral banners `role="status"`, errors `role="alert"`.

### Components and tokens

Reused: `Button`, `ButtonRow`, `Choice`, `Dialog`, `Select`, `StatusBadge`, `StatusMessage`, `ProgressBar`, `LiveStatus`, `ErrorWithRetry`, `FieldError`, `TextLink`, `Text`, `PageThumbnails`, `PageViewer`. New: `ui/PageDraftPanel`. No new token or icon. Badge icons: `check` "Added", `alert` "Failed", `ban` "Not added", `info` "Waiting" and "Reading".

### Visual plan per screen and state

Density: as the region mode. No new token.

- Viewer, idle: 1 the page image; 2 pager and "Select exercise"; 3 "Add pages to a lesson" (secondary, same row, wraps). "Added" badges quiet under the thumbnails. A reason stands as `Text` beside the button.
- Select mode: 1 the page; 2 primary "Choose a lesson"; 3 checkboxes and count (muted). `--space-button-gap` in the row; the checkbox centred under its thumbnail, `--space-adjacent`. The error line stands under the row.
- Dialog: `--dialog-width`; Course, Lesson (`--space-block` apart), the full or room line under Lesson (the room line only when more pages are ticked than the lesson has free parts), the notice as a neutral banner, foot "Cancel" then "Add pages" (stacked when narrow). Request errors above the foot.
- Panel running: 1 the page image; 2 heading (`--text-large`) and bar; 3 rows with `--color-divider` between, no card around each. Counts muted `--text-small`; a failure text in the danger colour. Queued: "Waiting to start…", bar at 0.
- Panel stopped early: danger banner above the rows; rows "Not added".
- Panel stopped by the teacher: neutral banner `stopped`, with `stillReading` while a page runs.
- Panel done: success banner `summary` with a second line `counts` of the totals, "Open the lesson", `checkItems`, the image block (line and link per page, then `deleteImage`), rows, "Close" (quiet). All failed: neutral banner.
- Links, `checkItems` and the image block also show on a stopped or failed draft that added a page, once no page runs for the stopped one. "Close" shows once the draft has ended and no page runs.
- Panel with a gone lesson: h2 "Added pages", a neutral line, for a `done` draft the summary as a neutral banner, rows, "Close"; no links.
- Idle viewer while a stopped draft's page runs: the button disabled, the reason beside it.

### Live-check items

- `/teacher/imports/<id>`, teacher, ru, 360 px: select mode, long badges and buttons in the strip and row; dialog; panel with a long failure text. Reason: locale and width not shot.
- Same, en, about 900 px: panel above the viewer with the disclosure. Reason: width not shot.
- Same, en, 1280 px, a 40-page self-drawn PDF, fake provider: strip and panel scroll on their own; "Select all". Reason: overflow beyond the shots.
- Same, ru, 360 px: marks under the thumbnails ("Ожидает", "Читается", "Добавлена", "Ошибка") on one line, not clipped, the strip scrolling. Reason: narrow slot width, locale not shot.
- Same, en, keyboard and VoiceOver: checkbox names, one announcement per step, focus after start, stop, close, "Convert by region". Reason: screen reader.
- Same, en, two tabs: stale marks, `DRAFT_RUNNING`, a stop in one tab seen in the other; hide the tab, come back. Reason: browser behaviour.
- Same, en, local stack with the fake provider: add two pages end to end, open the lesson, convert one image block and save. Reason: real endpoints, tests mock them.
- Same, en, 1280 px: delete the draft's lesson in another tab, reload; the panel without name and links. Reason: two screens, state not shot.
- `/teacher/courses/<c>/lessons/<l>`, teacher and a student with access, en, 1280 and 360 px: parts "Page N" appear after a reload. Reason: other screen, unchanged code.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border. Quiet: transparent" (design-code.md#Buttons, icons and tooltips)
- "The accent is for actions and place, never for status." (design-code.md#Colour)
- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (design-code.md#Direction)
- "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... no wrapping. Tones: neutral, success, danger" (design-code.md#Components/Badge)
- "`right`, `wrong`, `clock` are answer results ... `check` marks ... a saved state and \"just added\"" (design-code.md#Buttons, icons and tooltips)
- "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`." "the retry button sits below it at its own width" (design-code.md#Components/Banner)
- "The safe choice comes first"; "First focus skips the head close button and goes to the first field" (design-code.md#Components/Dialog)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... and its width does not change" (design-code.md#States)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action" (design-code.md#States)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (design-code.md#Space and shape)
- "Buttons never touch fields, cards or each other"; "Parents lay children out with `gap`"; "A box is a surface fill plus a divider; a card is not wrapped around everything." (design-code.md#Space and shape)
- "Side panel ... progress (a step bar, `--progress-height`, current step in accent, the rest `--color-divider`)"; "\"Your answers\" then folds behind a disclosure button" (design-code.md#Components/Lesson and homework (student))
- "`aria-expanded` and `aria-controls` on every disclosure" (design-code.md#Accessibility)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "nothing is restored when the person moved focus to another control during the request" (design-code.md#Accessibility)
- "A link to the same path with another query is still a view change and focuses the heading." (design-code.md#Accessibility)
- "Content blocks in a lesson carry the course's `lang`" (design-code.md#Accessibility)
- "Wide is `64rem` and up (rail); narrow is below"; "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping" (design-code.md#Layout and screens)
- "UI copy is neutral, sentence case, second person, no apologies"; "A busy label on a button is a noun"; "a one-letter word is followed by a non-breaking space" (design-code.md#Copy and languages)
- "A message says what happened and how to fix it." (project-rules.md#Resolved conflicts, C10)
- "Native elements first ... Never add key handlers to a `<button>`" (project-rules.md#Resolved conflicts, C7)
- "pages ... import no CSS and set no `className`"; "Reuse an existing token first" (project-rules.md#Base rules, C3)
- "Checkboxes/radios: label + control share single hit target"; "Submit button stays enabled until request starts"; "`font-variant-numeric: tabular-nums` for number columns"; "Large lists (>50 items)" do not apply (at most 40) (checklist.md#Rules)
- "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Robust)
- "Interactive targets must be at least 24 × 24 CSS pixels" (accessibility.md#Operable)
- "Don't force users to re-enter information they already provided" (accessibility.md#Understandable)
- "constraints that prevent invalid input"; "work kept when something fails (no wiped form)"; "loading indicators ... progress indicators for multi-step processes" (critique-rubric.md#Nielsen's 10 heuristics)
- "Is there one clearly primary element per screen"; "Do empty, loading and error states keep the layout steady, with no jumps?" (visual-criteria.md#1. Hierarchy, #6. Density)
- "If it is said elsewhere, do not repeat it here." (visual-passes.md#Distill)

### Shot list

Desktop 1280x800, mocked requests, drawn pages, invented texts.

| Shot | Reason |
|---|---|
| `before`: the ready viewer (before the change) | the toolbar changes |
| `pages-select`: two ticked, one "Added", one-row toolbar | the new mode |
| `pages-dialog`: course, lesson, notice, "room for" line | the new dialog |
| `pages-running`: done, reading and waiting rows | the new panel |
| `pages-done`: summary, image block, one failed page | the result |
| crop `pages-thumbs`: waiting, reading, added, failed, ticked | new states of the strip |
| crop `pages-stopped`: stop-code banner with "Not added" rows | the early stop |
| crop `pages-cancelled`: stopped banner with a page still reading | the teacher's stop |
| crop `pages-lesson-full`: the field message of the dialog | the refused choice |
| crop `pages-button-disabled`: the button with its reason | a disabled control with text beside it |
| crop `pages-load-error`: the drafts alert with "Try again", the button disabled | a new error state above the viewer |
| crop `pages-dialog-starting`: "Starting…", fields disabled | the busy state, width kept |
| crop `pages-dialog-error`: a request error above the foot | a new error place in the dialog |
| crop `pages-dialog-empty`: a course with no lesson, link and "Check again" | the empty state |
| crop `pages-limit`: 40 ticked, the limit line, others disabled | the limit state of the mode |
| crop `pages-none`: "Select at least one page." under the row | the mode's error line |
| crop `pages-queued`: "Waiting to start…", bar at 0 | the panel before the first page |
| crop `pages-lesson-gone`: "Added pages", the line, no links | a different panel head and body |
| crop `pages-all-failed`: the neutral summary banner | the result with nothing added |
| crop `pages-stopping`: "Stopping…" | the busy state, width kept |
| crop `pages-stop-failed`: the stop failure banner | a new error place in the panel |
| crop `pages-dialog-no-courses`: the text and its link | the empty state |
| crop `pages-dialog-loading`: "Loading…" in a select | the loading state |
| crop `pages-dialog-load-failed`: a failed lesson list with "Try again" | the load error of the dialog |

## Risks / Trade-offs

- [The alert of a `failed` draft is mounted again after "Done" of the region mode or a change across 64rem, and a screen reader may say it again] → accepted limit of one banner component; the success and stopped banners mounted with their text are not announced again.
- [A part or lesson deleted after a draft leaves its pages claimed (`content-import` R14-S10): the teacher who wants to redo it finds "All pages are already added."] → the way out is to import the file again; no new UI.
- [A lesson deleted while the panel is open, with no unfinished page] → the links lead to the lesson page's own not-found state until a reload.
- [The mark of another tab's waiting page reads "Added"] → the list gives only `draftedPages`; the page cannot be selected either way.
- [A second picture through the region mode] → see "The held picture and the image items".
