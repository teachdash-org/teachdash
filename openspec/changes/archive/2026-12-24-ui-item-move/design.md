# Design

## Context

See `proposal.md`. `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}/move` takes `{targetCourseId, targetLessonId, targetPartId, position?}` and answers 200 with the item (`items` R10). It answers 404 for any gone or foreign source or target alike, 409 `LANGUAGE_PAIR_MISMATCH` and 409 `ITEM_LIMIT_REACHED`. A move to another lesson deletes the item's answers and homework rows (`items` R11). `GET .../items/{itemId}/delete-impact` gives the number of students the source lesson is open for (`content-delete-impact` R2).

## Goals / Non-Goals

**Goals:** one dialog flow on the lesson page; new code in new files.

**Non-Goals:** no backend change, no position choice, no refactor of `CopyLessonDialog`, no new `Dialog` prop.

## Decisions

1. **API.** `moveItemToPart(source, itemId, target)` in `api/items.ts`; the body holds the three target ids and no `position`. Not the existing `moveItem`, which changes the position.
2. **Head button.** `ui/EditorPane.tsx`: a `move` button after "Delete" (desktop) and after "Down" (phone line), with `onMoveTo` and `registerMoveTo` in `EditorActions`. None on a draft.
3. **Press on "Move"** (`LessonPage`): ignored while `moveLocked()` (a part move, or any item request, a Save and a create included), and in the whole "item is gone" state (`web-content-items` R8-S19), whether its row is already removed or still listed after a Save answered 404. Else through `leaveItem`: with unsaved changes "Discard changes?", then the draft is reset (`dropDraft`) and the dialog opens, the pattern of `openPickerDiscarding`.
4. **Target lists.** `pages/useMoveTarget.ts` beside `useMatchingCourses`: the chosen lesson and part, `listLessons(courseId)` and `listParts(courseId, lessonId)`, the newest request wins, a single candidate preselected (never right after a gone target: the select keeps its placeholder), the item's own part left out. A select whose list failed is disabled and shows its placeholder, not "Loading…"; "Lesson" is disabled while no course is chosen, and "Part" while no lesson is chosen. `useMatchingCourses` is used unchanged.
5. **Dialog.** `pages/MoveItemDialog.tsx` holds the selections and renders one of two separate `Dialog` mounts (distinct components or `key`s): the choose step (a form, no `body`, errors above the foot) and the confirm step (`body` = target line and warning, `describeBody` default, `DeleteImpactLine` with `items.moveTo.impact` as its child, request errors through `error`). One shared `Dialog` node would neither read the description nor set the first focus. `useDeleteImpact` reads the count per mount of the confirm step and aborts it on "Back". While the move runs the count is held (`hold`/`release`). "Back" reopens the choose step with initial focus on the primary. Both mounts return focus to the head's "Move", with `fallbackFocus` naming the registered "Move" button, since crossing 64rem builds the head again. The move dialog is part of `anyDialog` and `closeDialogs()`, so a background read that finds the lesson gone closes it (R17-S19).
6. **Primary label.** "Move item" while the current lesson is chosen (sends at once), else "Continue".
7. **404.** Inside the running submit (the dialog stays busy) the lists are read again in this order: courses (current missing: the lesson not-found state; chosen missing: course gone), the chosen course's lessons (when the chosen course is the current one and lacks the current lesson: the lesson not-found state; chosen missing: lesson gone), the chosen lesson's parts (chosen missing: part gone), else the source is gone. A failed read shows the load state with "Try again" and classifies after a successful retry, as the copy dialog does. A count answered 404 goes straight to the gone state. While the dialog opens or loads its lists, the current lesson missing (its parts answer 404, or the current course's lesson list lacks it) closes the dialog and shows the lesson not-found state (R9-S6); any other lessons or parts load answered 404 is the gone course or lesson.
8. **409 and gone target** return to the choose step; other failures stay on the step that sent the request.
9. **The page after a move.** The request runs under the one item guard (`items.hold()`), as a delete does.
   - Same lesson, the target part's items loaded at the answer: the row is removed from the source list and appended to the target list in one batch, so `?item` is never dropped and the pane is not rebuilt; both lists are requested again. The part of the last action is the target part. Announce `items.movedTo`, focus "Move".
   - Same lesson, the target's items loading or failed: the path of the other-lesson move below without the count raise (the target is the open lesson, whose line already counts the item), with `items.movedTo` as the visible status and no link; the target's items are requested again.
   - A failed reload after any move keeps the rows under the existing reload-failed notice; a selection that stayed, stays.
   - Other lesson: the path of a finished delete (row removed, `?item` replaced, focus to the neighbour, items requested again) with no "Item deleted."; then the status. The target lesson's `itemCount` in the page's lessons list state is raised by one when it has valid counts (no request).
10. **Status.** A new kind of the outline's status slot, tone success, with a `TextLink` under it that carries `{title, userId}` link state. The same kind without a link shows the not-loaded same-lesson move. It is not a part status, so the parts load alert does not hide it (as `lessonRenamed`). `ui/TextLink` gets an optional `onClick`; with unsaved changes the page's handler takes a plain click (`isPlainClick`), prevents it and navigates through `leaveItem`, which asks "Discard changes?". After the navigation the frame focuses the new page's `h1`. Opening a move dialog clears the slot. On phones the outline mounts when the editor view closes: the text is set after the empty region is in the page (`web-client` R31). After the text and the focus are set, the status and its link are scrolled into the window when they lie outside it (`block: 'nearest'`); focus stays where it is.
11. **Source gone, "Close".** The dialog closes and the page runs `finishItemDelete(..., itemGone: true)`, the path of a delete answered 404.
12. **Errors.** `errors.LANGUAGE_PAIR_MISMATCH` is added, so `messageForCode` shows it here and in the copy dialog. The limit banner is the dialog's own string with the part title.
13. **`ConfirmCloseDialog`** passes `body={body}` and `error={error}` to `Dialog` and drops its `Text` and `StatusMessage`. Both close confirmations get the R50 look. No string changes.

No new dependency. No Flyway migration.

## Wording for `design-code.md` (not edited here; PR block "Decisions to check")

"Buttons, icons and tooltips/Button roles", the edit actions line, becomes: "Edit actions on part and item heads (Rename, Up, Down, Delete, and "Move" on an item head) are words only, in muted text colour (hover: text colour). Move actions are words ("Up", "Down", "Move") at every width, 360 included."

"Components/Builder", editor head: the word buttons become ""Up", "Down", "Delete", "Move" (muted)", and the phone sentence becomes "On phones "Delete" is on the title line at the right and "Up", "Down" and "Move" on the line below".

## Files shared with PR #987

`LessonPage.tsx`, `LessonPage.test.tsx`, `items.spec.ts`, `ui/Select.tsx`, `ItemRows`, `en.json`, `ru.json`. Edits stay small and local; `ui/Select.tsx` and `ItemRows` are not expected to change. The dialog, its hook and its tests are new files (`pages/MoveItemDialog.tsx`, `pages/useMoveTarget.ts`, `pages/MoveItem.test.tsx`, `e2e/moveItem.spec.ts`). New string keys go next to their own section, with no reordering.

## Existing tests the fourth button changes

| Test | Change |
|---|---|
| `ui/EditorPane.test.tsx`, the two exact name lists | "Move" added, `en` and `ru` |
| `e2e/items.spec.ts`, the R8 tab-order step (Tab from "Delete" to the Title field) | starts from "Move" |
| `e2e/items.spec.ts` R3-S1 | four buttons, names, right edge of the fourth |
| `e2e/items.spec.ts` R3-S2 | four buttons, four Russian words, "wraps" with the tree hidden in `ru` |
| `e2e/items.spec.ts` R3-S27 | four buttons; right edge of "Move" at 1440; under the title at 1280 |

No assertion is dropped. Tests that pass unchanged and get "Move" added for coverage: `items.spec.ts` R3-S10, R3-S24, R3-S26; `itemsPhone.spec.ts` (head order, R3-S3, R3-S4); `LessonPage.test.tsx` R3-S3. `focusRing.spec.ts`, `russianFit.spec.ts`, `ruPages.test.tsx` and the other head loops of `LessonPage.test.tsx` are checked by running them.

## Risks / Trade-offs

- [**First thing measured in the code phase** (decision 10): the four buttons may not fit where R3-S1, S2 and S27 expect] → measure the title-line need against the column in `en` and `ru` at 1024, 1280 (tree shown and hidden) and 1440 before other code. Estimates, not measurements: they wrap at 1280 with the tree and fit at 1440 and at 1280 with the tree hidden in `en`; in `ru` they wrap in any single column. A scenario that proves false is corrected before the code review.
- [The move commits but the answer is lost, and the retry gets 404] → the gone banner says "moved or deleted".
- [The row leaves the old part before it enters the new one, and the page drops `?item`] → both lists change in one batch (D9).
- [The count is 0 while students with a closed lesson have answers] → the fixed warning is shown for every count.
- [Lessons or parts with equal titles look the same in a select] → accepted.
- [The target part is full and the client learns it only from the 409] → the banner and a new choice.
- [The dialog's box moves from centred to anchored on "Continue"] → accepted (decision 14).

## UI design

### Screens touched

The teacher's lesson page (editor head, the outline's status place), the new move dialog, and the two close confirmations of a student's lesson access.

### Layout (desktop and 360 px)

- Head from 64rem: one group "Up", "Down", "Delete", "Move", `--space-adjacent` apart; under the title as one group when narrow.
- Head at 360: "Delete" on the title line; "Up", "Down", "Move" below, wrapping allowed.
- Dialog: `--dialog-width`, foot buttons right-aligned; stacked at 360 with the safe choice first.

```
+ Move “Theory”                          [x] +   + Move “Theory”                          [x] +
| Course                                      |   | Move to “Dialogues” in “At the market”      |
| [ English B1 (this course)              v ] |   | (English B1)?                               |
| Lesson                                      |   | Moving to another lesson deletes ...        |
| [ At the market                         v ] |   | The lesson is open for 3 students. ...      |
| Part                                        |   |                      [Back] [Move item]     |
| [ Dialogues                             v ] |   +---------------------------------------------+
|                      [Cancel] [Continue]    |
+---------------------------------------------+
```

### States per screen

| State | What shows |
|---|---|
| Choose, loading | lists not yet there are disabled selects with "Loading…" ("Part" with no lesson chosen: disabled, placeholder); primary disabled; focus on Cancel |
| Choose, empty | muted line under Part or Lesson |
| Choose, field error | under the select, `aria-invalid`, focused |
| Choose, load error | danger banner above the foot; "Try again" (secondary) in the primary's place; the failed select disabled with its placeholder |
| Choose, request error (limit, mismatch, gone target, other) | danger banner above the foot |
| Confirm | target line, warning, count line (counting, count, nothing for 0, failed); "Back" focused, danger "Move item" |
| Confirm, request error | banner below the foot (`error`) |
| Busy | "Moving…" at the reserved width; all controls disabled; Escape blocked |
| Source gone | banner only; foot "Close" (secondary, focused) |
| Page, success, same lesson, target loaded | item selected, last in the target part; no banner |
| Page, success, same lesson, target not loaded | row gone, prompt; success status with no link |
| Page, success, other lesson | success status in the outline's status place, text link under it |
| Close confirmations | same text and buttons; body colour, anchored, error below the buttons |

### Copy (i18n keys and text)

In `ru` a non-breaking space follows each one-letter word. `coursePicker.*` is reused as it is.

| key | en | ru |
|---|---|---|
| `items.move.action` / `actionFor` | Move / Move: {{title}} | Переместить / Переместить: {{title}} |
| `items.moveTo.title` | Move “{{title}}” | Переместить «{{title}}» |
| `items.moveTo.lesson` / `part` | Lesson / Part | Урок / Часть |
| `items.moveTo.currentLesson` | {{title}} (this lesson) | {{title}} (этот урок) |
| `items.moveTo.choosePart` / `chooseLesson` | Choose a part… / Choose a lesson… | Выберите часть… / Выберите урок… |
| `items.moveTo.partRequired` / `lessonRequired` | Choose a part. / Choose a lesson. | Выберите часть. / Выберите урок. |
| `items.moveTo.noParts` / `noLessons` | This lesson has no other part. / This course has no lessons. | В этом уроке нет другой части. / В этом курсе нет уроков. |
| `items.moveTo.continue` / `submit` / `submitting` | Continue / Move item / Moving… | Продолжить / Переместить элемент / Перемещение… |
| `items.moveTo.cancel` / `back` / `close` | Cancel / Back / Close | Отмена / Назад / Закрыть |
| `items.moveTo.confirm` | Move to “{{part}}” in “{{lesson}}” ({{course}})? | Переместить в часть «{{part}}» урока «{{lesson}}» (курс «{{course}}»)? |
| `items.moveTo.warning` | Moving to another lesson deletes the answers to this item, also of students whose lesson is closed, and removes it from homework. | При переносе в другой урок ответы на этот элемент удаляются, в том числе у учеников с закрытым уроком, а сам элемент убирается из домашних заданий. |
| `items.moveTo.impact_one` | The lesson is open for {{count, number}} student. Their answers to this item will be deleted. | Урок открыт для {{count, number}} ученика. Ответы на этот элемент будут удалены. |
| `items.moveTo.impact_other` (`ru`: also `_few`, `_many`) | The lesson is open for {{count, number}} students. Their answers to this item will be deleted. | Урок открыт для {{count, number}} учеников. Ответы на этот элемент будут удалены. |
| `items.moveTo.limit` | “{{part}}” has reached the item limit. Choose another part or delete an item there. | В части «{{part}}» достигнут предел числа элементов. Выберите другую часть или удалите элемент в этой. |
| `items.moveTo.gone` | This item is no longer in this part. It may have been moved or deleted. | Этого элемента больше нет в этой части. Возможно, его переместили или удалили. |
| `items.moveTo.targetGone` | That choice no longer exists. The list has been updated. | Выбранного больше нет. Список обновлён. |
| `items.moveTo.loadFailed` | Lessons and parts could not be loaded. | Не удалось загрузить уроки и части. |
| `items.movedTo` / `movedToLesson` | Item moved to “{{part}}”. / Item moved to “{{lesson}}”. | Элемент перемещён в часть «{{part}}». / Элемент перемещён в урок «{{lesson}}». |
| `items.moveTo.openLesson` | Open “{{lesson}}” | Открыть урок «{{lesson}}» |
| `errors.LANGUAGE_PAIR_MISMATCH` | The course languages do not match. Choose a course with the same languages. | Языки курсов не совпадают. Выберите курс с теми же языками. |

### A11y

- Choose step order: close, Course, Lesson, Part, Cancel, primary; first focus Cancel while loading, then Course. Confirm: close, Back, Move item; first focus Back. "Back": focus on "Continue".
- The confirm step's description is its `body` (`aria-describedby`, set by `Dialog`).
- Selects `aria-required`; field errors `aria-invalid` and `aria-describedby`; error banners `role="alert"`; success `role="status"`, in the page before its text.
- Head button name "Move: {{title}}". Focus never on `<body>`.

### Components and tokens

Reused: `Button` (`muted`, `secondary`, `danger`), `Dialog`, `DialogActions`, `Form`, `Select`, `Text`, `StatusMessage`, `TextLink` (gets an optional `onClick`), `DeleteImpactLine`, `useSubmit`, `useFieldErrors`, `useMatchingCourses`, `useDeleteImpact`. New components: the move dialog only. No new token.

### Visual plan

- **Editor head.** Primary: item title; secondary: position line; tertiary: the muted words Up, Down, Delete, Move. Desktop: one group, `--space-adjacent`; under the title as one group when narrow (expected in `ru`, and in `en` at 1280 with the tree). Phone: "Delete" on the title line; "Up", "Down", "Move" below.
- **Dialog, choose step.** Title `--text-large`; selects `--space-block` apart; foot "Cancel" (secondary), then "Move item" or "Continue" (primary). Centred form dialog.
- **Dialog, confirm step.** Own `Dialog` mount, same title; target line and warning in body colour, the count line in body colour with reserved height; foot "Back" (secondary), "Move item" (danger); request error below the foot; top anchored.
- **Dialog, source gone.** Banner; foot "Close" (secondary).
- **Page after success.** Same lesson, target loaded: the row last in the target part with the selected look. Same lesson, target not loaded: the success status, no link. Other lesson: success `StatusMessage` in the outline's status place, `TextLink` under it.
- **"Close all" / "Close for all".** Same text and buttons; body in body colour, dialog anchored, error below the buttons.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/teacher/courses/{id}/lessons/{id}?item=`, teacher, `en`, `ru`, 360 | head with four buttons, long title and part name | phone, locale |
| same, `ru`, 1024 and 1280 | where the actions wrap | widths, locale |
| same, `en`, `ru`, 1280 tree shown and hidden, and 1440 | where the four buttons wrap | widths, locale |
| same, `en`, `ru`, 360 | dialog with 200-letter course, lesson and part titles; confirm step; limit banner | phone |
| same, `ru`, 1280 | confirm step with counts 1, 2, 5; success banner and link | locale |
| same, `ru`, 360 | after a move inside the lesson and to another lesson | phone |
| same, `en`, 1280, the target's items held | status with no link after a move inside the lesson | needs a held request |
| same, `en`, 200% zoom | dialog | zoom |
| student's lessons page, teacher, `ru`, 360 and 640x360 | both close confirmations with a failed request | phone, locale, short window |

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#Components/Dialog: "width `min(var(--dialog-width), 100% - 2 * var(--space-group))` ... foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first ... First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields."
- design-code.md#Components/Dialog: "A dialog whose body is one loaded field keeps its height between loading, ready and load error ... a load error's "Try again" takes the primary's place in the foot. A delete dialog keeps the count line's height in every state, so its buttons never move."
- design-code.md#Components/Fields: "A field is a label (600), the control, an optional hint ... and an error"; "Select: native `<select>` with `appearance: none` and an inset chevron icon".
- design-code.md#Components/Builder: "Editor: head: the type icon (muted), the item title ..., "Item n of N in Part" ... and the word buttons "Up", "Down", "Delete" (muted); the whole line drops under the title when it does not fit ... On phones "Delete" is on the title line at the right and "Up"/"Down" on the line below". (This change adds "Move".)
- design-code.md#Components/Builder: "Item row: a `button` row (no buttons inside)".
- design-code.md#Buttons, icons and tooltips/Button roles: "Primary: accent fill ...; one primary per group. Secondary: surface fill, control border. ... Danger: `--color-danger-action` fill and on-accent text, only for the destructive confirmation inside a dialog." "Edit actions on part and item heads ... are words only, in muted text colour". "Form buttons, primary buttons, dialog footer buttons ... keep their text."
- design-code.md#States: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change". "Error: ... `--color-danger-text` border ... `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." "Empty: text that says what is missing". `:focus-visible` outline, never `outline: none`.
- design-code.md#Components/Banner: "Error banners are `role="alert"`; success and neutral banners are `role="status"`."
- design-code.md#Accessibility: "A pending request keeps the dialog open." "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element; then the delete rule applies." "An item delete moves focus to the next item row in the same part, else the previous item row, else that part's "Add item"". "When the pressed control disappears, focus moves to a named target, never to `<body>`".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- design-code.md#Copy and languages: "neutral, sentence case, second person, no apologies"; ru: "action buttons are verbs in the infinitive"; "A busy label on a button is a noun too"; "No «пожалуйста»"; non-breaking space after a one-letter word; «» quotes; ё.
- project-rules.md#Base rules: tokens only; pages "set no `className`"; "Buttons never touch fields, cards or each other."
- project-rules.md#Resolved conflicts: C7 native elements first; C10 "A message says what happened and how to fix it."; C9 `--control-height`.
- checklist.md#Navigation & State: "Destructive actions need a confirmation in a native `<dialog>` ... never immediate"; checklist.md#Forms: "Warn before navigation with unsaved changes"; checklist.md#Content Handling: "anticipate short, average, and very long inputs".
- web-client spec R50 Confirmation dialogs: "SHALL have its body text as its accessible description, except the lesson, part and item delete dialogs. Its body and count line SHALL be in the normal text colour. Its top SHALL be anchored, not centred. Its request error SHALL stand below the footer buttons ... Form dialogs are not covered."

### Shot list

Desktop 1280x800, `en`.

| # | Shot | Reason |
|---|---|---|
| 1 | full: lesson page with an item open (with a "before" crop of the head) | head changes |
| 2 | full: dialog, choose step, another lesson picked | the new dialog |
| 3 | full: page after a move to another lesson | banner, link, focus |
| 4 | crop: confirm step with a count | new state |
| 5 | crop: loading | state |
| 6 | crop: no other part, with field error | empty state |
| 7 | crop: limit banner | long error |
| 8 | crop: source gone with "Close" | other foot |
| 9 | crop: list load failure with "Try again" and the failed select | state |
| 10 | crop: "Close all" confirmation with its error below the buttons (with a "before" crop) | the look changes |
| 11 | crop: confirm step with its request error below the foot | new dialog's error place |
| 12 | crop: busy "Moving…" | busy state of the new dialog |
| 13 | crop: confirm step with the count line loading, and failed | count states |
| 14 | crop: page after a move inside the lesson, target loaded | row last in the target part, selected |
