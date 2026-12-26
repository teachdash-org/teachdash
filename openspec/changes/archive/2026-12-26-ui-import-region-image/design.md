# Design

## Context

See `proposal.md`. On `main`:

- `pages/ImportPage.tsx` holds region, type and course; `changeRegion`, the page-change block and `stopSelecting` are where a region goes. `regionDraft.saved` renders the success message, also in the "not available" state (`keepSaved`). `readImportAgain` reads the import and shows its state.
- `pages/ImportRegionSetup.tsx` shows alert, type, course, "Get draft"; `ImportRegionFailure.tsx` the alert; `ImportRegionPickers.tsx` lesson and part (needs `headingRef`); `useDraftPlace.ts` holds the choice, takes the address only until its first `open(courseId)`, and `reread()` follows a 404.
- `pages/useRegionDraft.ts` saves the draft (in-flight ref, `mounted` check); `useRegionLeave.tsx` guards "draft open or saving".
- `ui/EditorPane` translates `errors.banner` with no values; `notice` and `bannerAction` are its slots.
- `POST /api/teacher/imports/{id}/pages/{n}/crop` `{rect}` answers 201 `{id, kind, contentType, sizeBytes}`. Refusals: 400 `rect.*`, 404, 409 `IMPORT_NOT_READY`, 429, 422 `PAGE_UNREADABLE`, 413 and 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes`.
- The `image` item payload is `{mediaId, caption?, alt?}`; a blank caption is refused, so it is omitted; the caption limit is `MAX_CAPTION_LENGTH` (UTF-16 units).

## Goals / Non-Goals

**Goals:** no image or exercise created twice by the page's own doing; no crop repeated while its `mediaId` is known.

**Non-Goals:** a client timeout; aborting a create; finding a file of an unanswered crop; keeping the held picture across a reload; a general "multi-step save" helper.

## Decisions

### One hook for the picture and the chain

A new `pages/useRegionImage.ts`, held by the page:

- `picture`: `{mediaId?, sentTo?: Place, saved?: Record<courseId, {itemId, place}>}`, with the page number and the `Rect` it belongs to. `Place` is course, lesson, part and the part's title. The page drops it from the places where a region changes (unless the new `Rect` is equal), and after a success. The page number that falls back to 1 when the import is found gone drops nothing.
- `run(crop, place, flow, caption?)`: the chain of Clarification 23, steps (b) to (e), returning an outcome (`saved` with the item and whether it is in the chosen part, `captionNotAdded`, or a failure code). It works on its own copy of the picture, so a region dropped mid-chain (import gone) does not stop it.
- `crop` is `{page, rect}` with the fractions already computed: a draft takes it when it opens (kept in `RegionDraft`, from the request for the draft), the form when its save starts. `run` never needs the shown page, so a draft whose import is gone still sends the crop.
- A read of the chosen part looks for the held `mediaId` before it counts places. Form: no create when that part holds it. Draft: no image create once `saved` has the draft's course; a found image is stored there with the part where it is.
- The status line and "places needed 1" follow `saved[draft course]` only. A draft of another course has the unchecked checkbox and reuses `mediaId`.
- A lesson or part found gone by the read after a 404 drops every `saved` entry in it and keeps `mediaId`. For this `useDraftPlace` takes a callback that `reread()` calls with the lists it read, also when `retry()` ("Try again" after a failed read) runs it, so every re-read after a 404 reports. The checkbox then returns checked.
- One in-flight ref for both flows. `mounted` is checked before every call. No `AbortController`: a running call is left to end.
- `useRegionDraft.save` calls `run` with 2 places before its create when the box is checked and the image is not saved in the course, with 1 when it is, and not at all when unchecked with nothing saved.

Alternative: the state inside `useRegionDraft` with the form as a second mode of it. Rejected: the picture outlives the draft and the form.

A step is never repeated because its result is stored before the next one starts. An unknown image create is settled from the part's item list (`listItems`, an `image` item whose `payload.mediaId` is the held one); the server has no idempotency key.

### How a save ends

- Image form, created in the chosen part, or an unanswered create found there with the same or a blank typed caption: success as Clarification 29 with "Image saved.": region, form and caption cleared, focus on the selection.
- Image form, an image known saved and held by the chosen part, with the same or a blank typed caption: the same success with the `already` text.
- Image form, the chosen part holds the image (found or known) and a non-blank typed caption differs from the stored one: nothing created; form, region and caption stay; the neutral `captionNotAdded` message with "Open the item" (new tab) above the fields; focus back on "Save image" unless moved.
- Image form, an unanswered create found in another part: nothing more is sent; the `already` text with "Open the item" in the same neutral place, region and caption kept; the next press creates in the chosen part with the typed caption (Clarifications 25 and 28).
- Draft, the image in the chosen part: "The image and the exercise are saved.". In another part: the `already` text followed by "Item saved." (both existing keys, one banner). In both, "Open the item" leads to the exercise.

### Reads of the import

A crop 404, and in the form a crop 409 `IMPORT_NOT_READY`, call the page's `readImportAgain` (busy state kept while it runs), so the viewer shows its own state exactly as R7 does. In a draft, a 404 shows its own text and a 409 `IMPORT_NOT_READY` the `notReady` text, both with no read of the import, and the draft stays.

### Components

- `pages/ImportRegionImageForm.tsx`: course `Select`, `ImportRegionPickers` with its own refs, `TextArea` (3 rows, `lang`), `ButtonRow`, the alert and the neutral message above the fields. It takes the place of the type select and "Get draft" inside `ImportRegionSetup`'s column. With no course chosen it renders the lesson and part selects itself, empty and disabled with no "Loading…", and reads nothing. A course found gone keeps the pickers (`coursePicker.gone` with the title it had) and moves focus to the course select, which stays also with no course left: `headingRef` of `ImportRegionPickers` widens to any element and the form passes that select.
- `pages/ImportRegionSetup.tsx`: the "Save as image" button, not rendered while the alert offers the fallback; the form in place of the type and "Get draft".
- `pages/ImportRegionFailure.tsx`: the fallback button for the codes of Clarification 11, in the slot of `ui/ErrorWithRetry` where there is "Try again", else alone under the banner.
- `ui/ErrorWithRetry`: an optional `secondAction` slot, rendered with the retry button in one `ButtonRow`. Without it the markup is as now, so no other caller changes.
- `pages/ImportRegionDraft.tsx`: the checkbox or the status line, and under the checkbox the printed-answers hint, tied by `Choice`'s `describedBy`. `RegionDraft` carries `answersPrinted` (`answerSource === 'page'`) and `crop`.
- `useDraftPlace` is shared: the form calls `place.open(courseId)` when it opens and when the course changes, so the last lesson and part of either flow come back for the course used last (it keeps one choice, not one for each course).
- `ui/EditorPane`: an optional prop `bannerValues?: Record<string, string>` passed to `t(errors.banner, bannerValues)`; `SaveErrors` is unchanged.
- `useRegionLeave` also takes the caption-not-blank, image-saving and image-saved states and picks the dialog body. The caption state is true only while the form is open, so closing the mode leaves no guard for it; a running save stays guarded until it ends.
- `api/imports.ts`: `cropRegion(importId, page, rect)`, reading `id` with `toId`.
- `changeRegion` and the page change also clear the form's missing-region message as they do "Get draft"'s; the form's alert and neutral message go with a page change, "Done", "Cancel" and the next "Save image", the neutral message also with a changed region.

No new dependency, no Flyway migration. No text of `design-code.md` needs a change.

### Tests

- Vitest (new `pages/ImportRegionImage.test.tsx`, `ImportRegionImageBoth.test.tsx`, `ImportRegionImageFailures.test.tsx`): everything except layout. Each new test is proven able to fail (the report names the break). Existing tests stay unchanged.
- Playwright: one test, R11-S11, added to `e2e/importRegion.spec.ts`. It is written and not run before the merge, so it must not fail for reasons of its own on phone-safari: `tap` on touch projects (never `mouse` or `click` on the surface there); wait for the visible state each step reads before measuring; no fixed sleep; no dependence on fonts (no exact text widths or heights: compare boxes with the window); no assumption that Safari focuses a pressed button; scroll to the end of the page before comparing "Save image" with the tab bar. It is read once more before the code gate.

## UI design

### Screens touched

`/teacher/imports/<id>` in the region mode: the setup column, the draft editor's notice and footer, the discard dialog. No new route.

### Layout (desktop and 360 px)

Image form (>= 64rem), setup column, `--space-group` gaps as the column has:

```
| thumbs | [< 1/3 >] [Done]      | Course   [English v]            |
|        |  page with region     | Lesson   [v]                    |
|        |  (handles stay)       | Part     [v]                    |
|        |                       | Caption (optional) [3 rows   ]  |
|        |                       | [Save image] [Cancel]           |
|        |                       | help                            |
```

Narrow (< 64rem, 360 px): one column; the image form follows the help under the image; buttons wrap; the checkbox follows the pickers in the editor; footer above the tab bar; no horizontal scroll with the long Russian labels.

### States per screen

| State | Image form | Draft |
|---|---|---|
| Empty | no course: no entry button; no lesson or part: link and "Check again" of the draft pickers | unchanged |
| Loading | pickers' "Loading…" | unchanged |
| Error | field errors (missing course, lesson, part; long caption); alert above "Course" | footer banner |
| Already saved | neutral message with "Open the item" above "Course" | status line in place of the checkbox |
| Printed answers | none | hint under the checkbox |
| Disabled | no course chosen: lesson and part, empty. While saving: selects, caption, "Cancel", "Done", pager, surface; "Save as image" while an extraction runs | checkbox, selects, "Discard" |
| Busy | "Save image" reads "Saving…" (width reserved) | "Save" reads "Saving…" |
| Success | success banner above the setup column | success banner |

### Copy (i18n keys and text)

Under `imports.region.image`, next to `imports.region`; no key is reordered. In `ru` a one-letter word is followed by a non-breaking space.

| Key | en | ru |
|---|---|---|
| `asImage` | Save as image | Сохранить как изображение |
| `instead` | Save the region as an image instead | Сохранить область как изображение |
| `save` | Save image | Сохранить изображение |
| `saved` | Image saved. | Изображение сохранено. |
| `also` | Also save the region as an image above this exercise | Также сохранить область как изображение над этим упражнением |
| `bothSaved` | The image and the exercise are saved. | Изображение и упражнение сохранены. |
| `already` | The image is saved in the part “{{part}}”. | Изображение сохранено в части «{{part}}». |
| `needsTwo` | “{{part}}” has one free place, and the image and the exercise need two. Choose another part, delete an item or clear the checkbox. | В части «{{part}}» одно свободное место, а для изображения и упражнения нужно два. Выберите другую часть, удалите элемент или снимите флажок. |
| `errors.quota` | Your library is full: the limit is {{limit}}. Delete items with files you do not need; the space is freed later, not at once. | Библиотека заполнена: лимит {{limit}}. Удалите элементы с ненужными файлами; место освободится позже, не сразу. |
| `errors.busy` | Other images are still being saved. Try again in half a minute. | Другие изображения ещё сохраняются. Повторите через полминуты. |
| `errors.unreadable` | This page cannot be read, so the image cannot be saved. Upload the file again. | Эту страницу не удаётся прочитать, поэтому изображение не сохранить. Загрузите файл заново. |
| `errors.draftUnreadable` | This page cannot be read, so the image cannot be saved. Clear the checkbox to save the exercise alone. | Эту страницу не удаётся прочитать, поэтому изображение не сохранить. Снимите флажок, чтобы сохранить только упражнение. |
| `errors.gone` | This file is no longer available. Clear the checkbox to save the exercise without the image. | Этот файл больше не доступен. Снимите флажок, чтобы сохранить упражнение без изображения. |
| `errors.generic` | The image could not be saved. Try again. | Не удалось сохранить изображение. Повторите попытку. |
| `maybeSaved` | The image may have been saved. Save again: the lesson is checked first. | Изображение могло сохраниться. Сохраните ещё раз: сначала проверим урок. |
| `closedMaybeSaved` | The image may have been saved. Check the lesson. | Изображение могло сохраниться. Проверьте урок. |
| `closedFailed` | The image could not be saved. | Не удалось сохранить изображение. |
| `discardImageBody` | The image is not saved and the caption will be lost. | Изображение не сохранено, подпись будет потеряна. |
| `discardAfter` | The draft is not saved and will be lost. The image stays in the part. | Черновик не сохранён и будет потерян. Изображение останется в части. |
| `savingBothBody` | The image and the exercise are being saved and may already be in the lesson. | Изображение и упражнение сохраняются и, возможно, уже есть в уроке. |
| `answersPrinted` | The answers are printed in this region: students will see them in the image. | В этой области напечатаны ответы: ученики увидят их на изображении. |
| `captionNotAdded` | The image is already saved in the part “{{part}}”. This caption was not added: open the item to change it. | Изображение уже сохранено в части «{{part}}». Эта подпись не добавлена: откройте элемент, чтобы изменить её. |
| `discardCaptionBody` | The caption is not saved and will be lost. | Подпись не сохранена и будет потеряна. |

Reused: `imports.region.errors.notReady`, `.errors.network`, `.cancel`, `.open`, `.saved`, `.needRegion`, `.tooSmall`, `.leaveSavingBody`, `items.image.caption`, `items.image.errors.caption.TOO_LONG`, `media.upload.errorQuotaUnknown` (no `limitBytes`), `items.moveTo.limit`, `.targetGone`, `.loadFailed`, `coursePicker.*`, `items.editor.saving`. The quota limit is formatted by `media/formatBytes`.

### A11y (focus order, keyboard, aria-*)

Order in the form: selection, course, lesson, part, caption, "Save image", "Cancel". Focus: course on open; "Save as image" on "Cancel"; selection after a success or a region message; the alert after a failure in the form, unless moved; "Save image" after the neutral message, unless moved; "Course" when the course is found gone; the first invalid field or "Save" in a draft. When the checkbox is replaced after a failed Save, focus is on "Save". Success and the form's neutral message `role="status"`, errors `role="alert"`. The draft's status line is plain text with no live role, announced once through the page's `LiveStatus` (with a new draft, after "The draft is ready."). The hint describes the checkbox. Caption and titles carry the course `lang`.

### Components and tokens

Reused: `Button`, `ButtonRow`, `Select`, `TextArea`, `Choice`, `StatusMessage`, `Text`, `ErrorWithRetry` (with the new slot), `TextLink`, `ImportRegionPickers`, `DiscardChangesDialog`, `LiveStatus`. No new component in `ui/`, no new token.

### Visual plan per screen and state

Density: as the builder editor and the mode of #502. No new token.

- Mode, a region drawn, lists ready (>= 64rem): 1 the page with its region; 2 type, course, primary "Get draft"; 3 secondary "Save as image", same button row (wraps). No types: `noTypes` text, course, "Save as image" as primary.
- Image form: as the sketch. Primary "Save image"; secondary "Cancel"; the page stays the largest element. Alert, when present, above "Course". Picker empty and load-failed states are those of the draft (link, "Check again", "Try again"); "Save image" stays and marks what is missing. With no course: lesson and part empty and disabled.
- Image form, field errors: the message under its select or the caption, the caption with the error border; the column grows, the page stays.
- Image form, already saved (caption not added, or found in another part): a neutral banner with "Open the item" above "Course", the fields and the typed caption unchanged.
- Saving: "Save image" busy "Saving…" (width reserved), everything else disabled, surface read-only.
- Saved: success banner above the setup column, as "Item saved.".
- Failure with fallback: danger banner, under it one button row: "Try again" (where the table of #502 gives one), "Save the region as an image instead", both secondary; with no "Try again" the second stands there alone.
- Draft (>= 64rem): under the editor head: Lesson, Part, checkbox (label wraps, box aligned to the first line), then the suggestion banner; `--space-group` between. With printed answers the hint stands directly under the checkbox, with its label's indent or flush, wrapping in the column. 1 editor and "Save"; 2 page with region; 3 place and checkbox.
- Image saved, exercise failed: the checkbox's place holds a plain status line with "Open the item"; footer banner of the exercise error.
- Saved with the image in another part: one success banner, the `already` text then "Item saved.", its "Open the item" to the exercise.
- Dialogs: the existing discard dialog with the new bodies.

### Live-check items

- `/teacher/imports/<id>`, teacher, ru, 360 px: image form, long button labels and checkbox wrap, footer banner `needsTwo` and `quota`. Reason: locale and width not shot.
- Same, teacher, en, real phone: caption field with the on-screen keyboard; "Save image" reachable. Reason: real device.
- Same, teacher, en, about 900 px: form and draft stacked. Reason: width not shot.
- Same, teacher, en, keyboard and VoiceOver: focus to course on open, back to "Save as image" on Cancel; "Image saved.", errors and the status line (once) announced. Reason: screen reader.
- Same, teacher, en, 1280 px, local stack, self-drawn page: one real "Save as image" (no provider needed), open the item, the picture matches the region; "Open full size". Reason: the real crop path, tests mock it.
- Lesson page of that item, student with access, en, 1280 and 360 px: the picture at the text column width. Reason: other screen, unchanged code.
- Same viewer, teacher, en: course with no lesson and lesson with no part in the image form. Reason: same layout as a #502 shot.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border." (design-code.md#Buttons, icons and tooltips)
- "The accent is for actions and place, never for status." (design-code.md#Colour)
- "A field is a label (600), the control, an optional hint ... and an error"; "Optional fields get "(optional)" in the label" (design-code.md#Components/Fields)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border ... and the message below it" (design-code.md#States)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... and its width does not change" (design-code.md#States)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action" (design-code.md#States)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (design-code.md#Space and shape)
- "Buttons never touch fields, cards or each other"; "Parents lay children out with `gap`" (design-code.md#Space and shape)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`." "the retry button sits below it at its own width" (design-code.md#Components/Banner)
- "The safe choice comes first" (design-code.md#Components/Dialog)
- "After a form request ends ... focus returns to the control that had it ... else to the submit button"; "where a spec names another target for a failure, that target wins" (design-code.md#Accessibility)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "nothing is restored when the person moved focus to another control during the request" (design-code.md#Accessibility)
- "Every sticky or fixed bottom bar ... reserves its height ... with `scroll-padding-bottom`" (design-code.md#Accessibility)
- "Content blocks in a lesson carry the course's `lang`" (design-code.md#Accessibility)
- "Wide is `64rem` and up (rail); narrow is below"; "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping" (design-code.md#Layout and screens)
- "UI copy is neutral, sentence case, second person, no apologies"; "A busy label on a button is a noun"; "In Russian copy a one-letter word is followed by a non-breaking space" (design-code.md#Copy and languages)
- "Copy is neutral ... A message says what happened and how to fix it." (project-rules.md#Resolved conflicts, C10)
- "Native elements first ... Never add key handlers to a `<button>`" (project-rules.md#Resolved conflicts, C7)
- "pages ... import no CSS and set no `className`"; "Reuse an existing token first" (project-rules.md#Base rules, C3)
- "Checkboxes/radios: label + control share single hit target"; "Warn before navigation with unsaved changes" (checklist.md#Rules)
- "Don't force users to re-enter information they already provided in the same session." (accessibility.md#Understandable)
- "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Robust)
- "Interactive targets must be at least 24 × 24 CSS pixels" (accessibility.md#Operable); controls take `--control-height` (C9)
- "constraints that prevent invalid input ...; work kept when something fails (no wiped form)" (critique-rubric.md#Nielsen's 10 heuristics)
- "Is there one clearly primary element per screen"; "Do empty, loading and error states keep the layout steady, with no jumps?" (visual-criteria.md#1. Hierarchy, #6. Density)
- "If it is said elsewhere, do not repeat it here." (visual-passes.md#Distill)
- "An action keeps the same name through the whole flow" (frontend-design-copy.md#Writing in the interface)

### Shot list

Desktop 1280x800, drawn pages and invented texts.

| Shot | Reason |
|---|---|
| `image-form`: region, pickers chosen, caption filled | main new state |
| `image-draft-checked`: draft with the checkbox checked | main changed screen |
| `image-saved`: success banner | end of the flow |
| `image-fallback`: failure banner with both buttons (`EXTRACTION_INVALID`) | R13 layout |
| crop `setup-buttons`, before (from #502) and after | the look of the row changes |
| crop `image-no-types` | the only-button case |
| crop `image-form-no-course` | lesson and part empty and disabled |
| crop `image-fallback-alone` | the fallback button alone under the banner (`NOTHING_RECOGNISED`) |
| crop `image-busy` | busy and disabled set |
| crop `setup-requesting` | "Save as image" disabled beside the busy "Get draft" |
| crop `draft-busy` | the disabled checkbox while a draft saves |
| crop `image-quota` | alert with the limit, focused |
| crop `draft-needs-two` | footer banner |
| crop `draft-image-already` | status line in place of the checkbox, with the exercise error |
| crop `image-form-errors` | missing lesson and part, caption too long |
| crop `image-form-already` | the neutral message with its link, caption kept |
| crop `draft-answers-printed` | the hint under the checkbox |
| crop `draft-saved-other-part` | the combined banner |
| crop `image-discard-dialog` | body after the image was saved |

## What later changes may rely on

For #503 ("Convert by region"), when its link starts the region mode:

- **The link.** The address is that of #502: `/teacher/imports/{importId}?n={n}&courseId={c}&lessonId={l}&partId={p}`. Nothing in it starts the mode yet; #503 adds that.
- **The mode** is `selecting` in `pages/ImportPage.tsx`; the lists of types and courses are read once, when it is first opened. It starts with no region, so neither the image form nor a draft can be opened by the link alone: the teacher draws the region first. A start from the link needs the guard of the "Select exercise" button (not on a page that is too small), and must not start the mode again after "Done". An import that is gone or not ready ends the mode.
- **The image form** is a state inside the mode, closed at the start, and offered with no extractor listed. It uses the course of the mode and the same `useDraftPlace` as a draft.
- **Preselection.** `lessonId` and `partId` of the address count once: for the first image form or draft opened since the page was loaded. After that the last choice wins. A course the teacher chose by hand also wins over `courseId`. The page is keyed by the import id only, so a link followed from the viewer itself (the result panel of #503) does not reset these choices: #503 has to set course, lesson and part itself there.
- **The held picture** (`useRegionImage`) knows only the file cropped from the current region since the page was loaded. It is not in the address and does not survive a reload. It does not know the image items that a page draft made: "Save as image", or the checkbox of the draft, adds a second picture beside such an item. The checkbox is unchecked by default, so converting a kept image adds only the exercise.
- **Leaving.** `useRegionLeave` guards an open draft, a typed caption and a running save, not a drawn region.

## Risks / Trade-offs

- [A crop whose answer is lost leaves an unused file that counts in the quota] → one for each lost crop answer, never a second item; the nightly clean-up removes it after the grace.
- [A place is taken in another tab between the read and the creates] → the exercise create answers 409 and the status line keeps the image from being added again.
- [The teacher deletes the saved image item elsewhere while the status line shows] → the line is not re-checked; the link shows that it is gone.
- [A draft the server keeps refusing leaves the image in the part] → accepted by the issue; the status line and the discard dialog say so.
- [The selection's help says "Enter goes on", but with the form open Enter does nothing] → accepted (Clarification 19).
- [A reload forgets the held picture] → the image would be saved again as a new item. The draft and the form with a caption or a running save ask first; after an unanswered create with a blank caption the form does not ask, so a reload there is not warned about and can lead to a second image. Accepted.
