# Design

## Context

See proposal.md. `api/studentLessons.ts` has `listAnswers`, which drops `locked`, and no `DELETE` helper; `apiRequest(path, {method: 'DELETE'})` adds the CSRF header and handles 204. `ui/AnswerFrame.tsx` maps any 409 on a send to the danger banner `studentLesson.locked`, always renders the send row, and shows the result block last in the form. `pages/StudentLessonPage.tsx` keeps the stored answers in a map, and `load(true)` re-reads the lesson and the answers and bumps `generation`, which remounts every frame. `ui/Dialog.tsx` already guards the browser's close on `dialog.open || !dialog.isConnected` (the second Escape in Chrome) and has `fallbackFocus`. `UnassignStudentDialog.tsx` is the template (safe button with first focus, danger confirm with busy label, `useRefocusAfterError`, 404 to `onGone`). Backend (not changed): item `DELETE` 204 / 409 `HOMEWORK_LOCKED` / 404, lesson `DELETE` 204 or 404, the answers read has `locked` on every entry (`answers` R8, R15; `homework` R6).

## Goals / Non-Goals

**Goals:** web-student-content R8 and R9 and the R4-S13 change, with existing components and tokens.

**Non-Goals:** see proposal.md "Out of scope". No new type of answer frame, no change to the item `View`s (a locked item reuses their `disabled` prop), no change to `Dialog.tsx` or `useSubmit`.

## Decisions

1. **`api/studentLessons.ts`:** `StoredAnswer` gets `locked: boolean` read as `entry.locked === true`; two helpers, `deleteItemAnswer(courseId, lessonId, itemId)` and `deleteLessonAnswers(courseId, lessonId)`, through `apiRequest` with `method: 'DELETE'`. 401 and 403 go to the existing session and role handling inside `apiRequest`.
2. **The locked state lives in `AnswerFrame`**: a state `locked`, true from `stored.locked` and set by a 409 on a send or on the restart. It sets the `View`'s `disabled` as `held` does, drops the send row and the "Answer again" button, and renders the neutral `StatusMessage` line in the send row's place inside a `tabIndex=-1` wrapper, which takes focus when the state is entered by a 409 (D6). The line replaces the banner `locked` in the banner table; the key `studentLesson.locked` gets the new text. Alternative, a new `View` read-only prop in every type: a change in every item type for a look the disabled state already gives (accepted: dimmed).
3. **"Answer again" belongs to the frame**, after the result block, shown when a stored answer is shown, not locked, not held, not busy, not reloading (D24). A new `ui/RestartDialog.tsx` (D26: `ui/AnswerFrame.tsx` imports nothing from `src/pages`; the submit hooks the dialog needs move to `src/ui` with it if they import nothing from `src/pages`, the old path re-exports them; a dialog that is no longer mounted does not report its result, D24) (one dialog for both restarts, `kind: 'item' | 'lesson'` picks the keys, the request and the failure copy) is modelled on `UnassignStudentDialog.tsx`: `useSubmit`, `useRefocusAfterError` on the confirm, `initialFocus` on "Cancel", `returnFocusTo` the opener, `fallbackFocus` named by the caller. Failures show the key's own text, not the server's (`useSubmit` shows the server text, so the dialog maps the error itself). Alternative, two dialog files: duplicate code.
4. **Item restart result (D7, D15, D17).** 204: the frame bumps its own `key` (the `View` takes its empty initial value, as with no stored answer), tells the page through the callback of decision 6, focus goes to that frame's "Send" and its live region is written; no `GET`. 409: the dialog closes, the frame locks and tells the page, focus to the line wrapper. 404: a re-read of the lesson as `recheck` does (R4-S12): 404 shows the not-available state; 200 closes the dialog and reads the lesson and the answers again as "Reload" does (R4-S11), focus on the h1 (an item that is gone or hidden from students leaves the page, so a retry that can only fail is never offered); a failed re-read (500, network) keeps the dialog with its error. A re-read of the answers after a 200, or the "Try again" re-read, that returns `locked: true` is treated like a 409 on a send: the locked line shows and focus goes to its wrapper (D25, R8-S9).
5. **Lesson restart result (D8).** The lesson button and its dialog live in `StudentLessonPage`, the footer in a small `ui/` wrapper with `ButtonRow startEdge` and the margin-top `--space-section` (a page imports no CSS). 204 calls `load(true)` (new `generation`, frames remount, locked items come back with their answers), sets `settled='title'`, and writes the status "Your answers are removed." into a page-level region that is always rendered. 404: `recheck` as in decision 4. A re-read that fails takes the existing failure paths of R3-S10 and R4-S14. A 404 follows decision 4: not-available on a lesson 404, a re-read with focus on the h1 on a lesson 200, the dialog error on a failed re-read.
6. **Visibility of the lesson button (D15)** is computed from the page's stored map: `!answersFailed` and at least one entry with `locked` false. The page fills that map only in `load()`, so every frame reports its stored state to the page through one callback, `onStoredChange(itemId, state)` with `state` one of `answered` (after a send, once the re-read of the answers shows the stored answer), `locked` (after a 409 on a send or on a restart) or `none` (after an item restart); the page updates the map from it with no re-read. R9-S1 runs (g) and (h) and R8-S9 hold it.
7. **Copy** under `studentLesson.restart.*` and the changed `studentLesson.locked`, `en` and `ru`, one-letter Russian words followed by U+00A0 (`copyRules.test.ts` holds). No full stop on the locked line (the i18n copy tests do not require one).
8. No new dependency and no Flyway migration.

## Tests

Each scenario R8-S1 to R8-S9 and R9-S1 to R9-S7 has a test with its ID at the start of the title: looks, focus order and 360-px behaviour in Playwright (`e2e/studentLesson.spec.ts`, stubbed requests), text and presence in Vitest (`StudentLessonPage.test.tsx`, a component test of `RestartDialog` where useful). R8-S8 and R8-S9 are also proved over the real backend in Playwright with a real homework (D11): the student answers, the teacher creates a homework with the item, the student sends it, and the page shows the locked state.

Existing tests that change (D10, engineer decision 1): `StudentLessonPage.test.tsx` `[web-student-content/R4-S13]` (the 409 run) and its copy-key test (the `locked` key now holds the line, which is no banner); `e2e/studentLesson.spec.ts` `[web-student-content/R4-S13]` (the 409 run) and `e2e/answerResultLayout.spec.ts` `[web-student-content/R4-S19]` (the banner stub becomes a 500). In the code phase a fresh `reviewer` checks the diff of these tests against the scenarios: no assertion of the 413, 500 and network runs is dropped or loosened. R4-S1 and R4-S15 are modified in this change (D16: a locked item has no primary button; "Answer again" joins the order after "Send"); the existing `[web-student-content/R4-S15]` e2e test gets the extra Tab step only where an answered item shows the new button, with no assertion loosened, and the R4-S1 test counts the primary buttons of the items that are not locked; both are logged as changed existing tests. The R9-S1 runs (g) and (h) and the 404 runs of R8-S6 and R9-S4 (the dialog closes and the page is re-read, D17) have Vitest tests.

## Risks / Trade-offs

- [A locked item keeps the dimmed `View`, not a true read-only look] -> accepted; a read-only prop in every type is out of scope.
- [A 409 line announced twice: the neutral line is `role="status"` and focus moves to its wrapper] -> accepted (D6).
- [Lesson `load(true)` drops typed, unsent text of every item] -> the dialog text does not promise to keep it.
- [A stale `locked` after a teacher sends homework in another tab] -> the 409 paths switch the frame.
- [A lesson restart racing an item send] -> not specified (D9); the backend order is safe.
- [The other specs and tests that quote the 409 banner of R4-S13] -> decided (D12): the three scenarios that quote it (dropdown R5-S7, matching R5-S7, free-text R5-S9) are modified in this change; the six that cite R4-S13 by reference stay true; every existing test asserting the old banner changes to the locked line (tasks 1.4).

## UI design

### Screens touched

The student's lesson page `/student/courses/<courseId>/lessons/<lessonId>` (the answer frame of every answerable item, a footer after the last part) and two new dialogs on it (one item, one lesson).

### Layout (desktop and 360 px)

- Item, answered and unlocked: View, "Send" (primary, as today), the result block, then "Answer again" (muted word button) in a `ButtonRow flush startEdge`, a sibling after the result block in the form, `--space-group` apart. At 1280 and at 360 it keeps its natural width, start-aligned (at 360 "Send" is full width above it); the name wraps rather than overflows.
- Lesson footer: "Start the lesson again" in a `ButtonRow startEdge` after the last part, `--space-section` below it, natural width at both widths.
- Locked item: View (disabled), the neutral line `--space-block` below it, the result block `--space-block` below the line; no button.
- Dialogs: `Dialog` at `--dialog-width`; title h2, body `Text`, the error `StatusMessage` below the body, `DialogActions` right-aligned and stacked below 64rem, "Cancel" first, then the danger confirm, `--space-button-gap` apart; at 360 the dialog keeps `--space-group` margin to the screen edge and scrolls inside when taller than the viewport.

### States per screen

- Empty: no answer, no "Answer again" and no lesson button; an empty lesson shows neither.
- Loading: the lesson and answers loading is unchanged; the restart shows the busy state of the dialog only.
- Error: the dialog error for 500, network and a 404 whose re-read says the lesson is there; the not-available state for a 404 of a gone lesson; the 409 is no error but the locked state.
- Loading, busy: the danger button reads "Removing…" with `aria-busy="true"`, width kept; "Cancel" and the head close button are disabled; Escape is stopped.
- Disabled: the locked item (`View` disabled, no buttons); "Answer again" is not rendered while its item is busy, held or reloading (D24).
- Success: the item is empty and answerable and announced; the lesson is re-read and announced.

### Copy (i18n keys and text)

A draft the engineer has not read. In `ru.json` a U+00A0 follows every one-letter word and «на», «из» (it is in the text below).

| key `studentLesson.restart.*` | en | ru |
|---|---|---|
| `item.action` | Answer again | Ответить заново |
| `item.actionFor` | Answer again: {{title}} | Ответить заново: {{title}} |
| `item.title` | Answer this item again? | Ответить на этот элемент заново? |
| `item.body` | Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again. | Ваш ответ, проверка учителя и комментарий будут удалены. Это нельзя отменить. После этого вы сможете ответить на элемент снова. |
| `item.failed` | The answer could not be removed. Try again. | Не удалось удалить ответ. Попробуйте ещё раз. |
| `item.done` | Answer removed. You can answer again. | Ответ удалён. Вы можете ответить снова. |
| `lesson.action` | Start the lesson again | Начать урок заново |
| `lesson.title` | Start the lesson again? | Начать урок заново? |
| `lesson.body` | All your answers in this lesson, the teacher's checks and comments will be removed. Answers of items in homework you sent are kept. This cannot be undone. | Все ваши ответы в этом уроке, проверки и комментарии учителя будут удалены. Ответы на элементы из отправленного домашнего задания сохранятся. Это нельзя отменить. |
| `lesson.failed` | The answers could not be removed. Try again. | Не удалось удалить ответы. Попробуйте ещё раз. |
| `lesson.done` | Your answers are removed. | Ваши ответы удалены. |
| `cancel` | Cancel | Отмена |
| `confirming` | Removing… | Удаление… |
| `studentLesson.locked` (text changes) | This item is in homework you sent | Этот элемент входит в отправленное домашнее задание |

The item's label is "Answer again" so that it no longer repeats the item types' own local reset "Start again" (word-box, sort, reorder, picture labels); changed by D23 (the issue names 'Start again'). The confirm button of each dialog reads like its trigger (`item.action`, `lesson.action`). `ru` strings are the usual formal «вы», sentence case, no apologies.

### A11y (focus order, keyboard, aria-*)

- Tab order of an answered item: its inputs, "Send", "Answer again". The lesson button is last on the page. A locked item has no tab stop; its line wrapper has `tabIndex=-1` and takes focus only through script.
- "Answer again" has the accessible name "Answer again: <title>" when the item has a title (the visible text first, WCAG 2.5.3), else its plain name. The icon-less word button has no `aria-label` on the lesson button.
- Each dialog is a native `<dialog>` named by its h2; Tab order head close, "Cancel", the danger button; first focus on "Cancel". Cancel, Escape and the head close return focus to the opener. A failure moves focus to the danger button (`useRefocusAfterError`); the error is a danger `StatusMessage` with `role="alert"`; a pending request keeps the dialog open (Escape stopped; Chrome's second Escape is guarded in `Dialog.tsx`).
- Success: item restart, focus on the item's "Send", the item's always-rendered `role="status"` region cleared then written; lesson restart, focus on the h1 and a page-level always-rendered `role="status"` region written. A 409 puts focus on the line wrapper. Never `<body>`.
- The locked line is a neutral `StatusMessage` (`role="status"`) with a decorative info icon (`aria-hidden`).

### Components and tokens (reused or new)

Reused: `Dialog`, `DialogActions`, `Button` (muted, secondary, danger), `ButtonRow` (`flush`, `startEdge`), `StatusMessage` (neutral and danger), `Text`, `LiveStatus`, `InfoIcon`, `useSubmit`, `useRefocusAfterError`. Tokens: existing only (`--space-group`, `--space-block`, `--space-section`, `--space-button-gap`, `--dialog-width`, `--control-height`, `--color-text-muted`, `--opacity-disabled`, `--color-neutral-*`). New: `RestartDialog.tsx` (D26) and one small footer wrapper, both in `src/ui`; no new token, no new icon, no new dependency.

### Visual plan per screen and state

- **Item, answered and unlocked.** Hierarchy: the `View`, "Send" (the only primary), the result block, "Answer again" (tertiary, muted word, no fill, no icon). Layout: a sibling after the result block, form gap `--space-group`, start-aligned; no new row for an unanswered item. Busy (sending) and held: the button is not rendered, the result block as it is.
- **Item, locked.** The `View` dimmed (`--opacity-disabled`), the neutral line (info icon, `--color-neutral-*`) `--space-block` below it in the send row's place, the result block `--space-block` below the line; no button. The line's wrapper, focused by script after a 409, has the same focus look as the page's other programmatic focus targets (the h1), existing tokens only (D19).
- **Lesson footer.** One muted word button after the last part, `--space-section` below it; hidden when not applicable.
- **Dialog, idle, item and lesson.** Title primary (`--text-large`), one body paragraph (the lesson's has two sentences more about kept answers), footer "Cancel" (secondary, focused) then the danger confirm. About 4 lines of body on desktop, 8 to 10 at 360 in `ru` (estimate).
- **Dialog, busy.** The danger button "Removing…", width kept, "Cancel" and close disabled (shot 3 shows it as a second crop, D19).
- **Dialog, error.** A danger `StatusMessage` between body and footer; focus ring on the danger button.

### Live-check items

1. `/student/courses/<c>/lessons/<l>`, student, `en` and `ru`, 360x800: an item with a result and "Answer again" (not hidden by the tab bar, start-aligned, no overflow), the lesson footer button, both dialogs (stacked buttons, the `ru` body wraps). Reason: the phone and `ru` are not shot.
2. Same route, a locked item (a sent homework): the line wraps at 360 in `ru`, the disabled `View` is legible.
3. Keyboard: Tab order View, Send, "Answer again"; Escape twice in a dialog (the second does nothing harmful, focus back on the opener); the error state keeps focus on the danger button.
4. A 409 on a send for an unanswered item of a sent homework: focus on the line with the focus look of the h1, and a screen reader (VoiceOver) reads it once or twice (accepted).
5. After an item restart and after a lesson restart, the announcement is read and focus sits on "Send" or the h1.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Buttons, icons and tooltips/Button roles`: "Danger: `--color-danger-action` fill and on-accent text, only for the destructive confirmation inside a dialog." Delete-like actions are "a muted, non-red word button ... Both always open a confirmation dialog".
- `design-code.md#Components/Dialog`: "The safe choice comes first ... First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields. Padding is `--space-block`." Foot: buttons right-aligned, `--space-button-gap`, stacked when narrow.
- `design-code.md#Components/Banner`: error banners are `role="alert"`, success and neutral `role="status"`.
- `design-code.md#States/Loading`: busy button disabled, progressive label, `aria-busy`, width unchanged. `States/Disabled`: `--opacity-disabled`, native `disabled`.
- `design-code.md#Space and shape`: "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons)". Parents use `gap`; components carry no outer margins.
- `design-code.md#Accessibility`: "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element"; "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "A pending request keeps the dialog open."
- `design-code.md#Copy and languages`: neutral, sentence case, second person, no apologies; `ru` formal «вы», infinitive buttons, noun busy labels («Удаление…»), U+00A0 after one-letter words, «ё».
- `project-rules.md`: C3 tokens only; C7 native elements, no key handlers on buttons; C9 `--control-height`; C10 messages say what happened and how to fix it; C12 focus on error per specs.
- `checklist.md#Navigation & State`: "Destructive actions need a confirmation in a native `<dialog>` (`src/ui/Dialog`) or an undo window".
- `accessibility-patterns.md#Dialogs`: use `src/ui/Dialog`; no hand-made focus trap; put the safe choice first. `#Live regions`: `StatusMessage` alert on error; announce through an always-rendered status region.
- `refactoring-ui.md#1`: one primary per view; "a muted secondary button often beats loud red for routine destructive actions"; do not hide deletions (the dialog names what is removed).
- `refactoring-ui-patterns.md#Dialogs`: confirmation up to `--content-width`, `--space-group` margin at 360.
- `visual-criteria.md#1 Hierarchy`: one primary element; secondary and tertiary quieter.

### Shot list

Desktop 1280x800, `en`, in `frontend/screenshots/ui-student-restart/`.

1. Full: the lesson page with answered gap-fill items, "Answer again" visible and the lesson footer button (both placements are new), plus a crop of an answered word-box item showing its own "Start again" and the restart "Answer again" (D27).
2. Full: the lesson page with a locked answered item and a locked unanswered item (the line, no "Send", no buttons), plus a crop of the locked line focused after a keyboard send answered 409, showing the h1's focus look (D19, D27).
3. Full: the item restart dialog, idle (a new dialog), with a crop of the same dialog busy ("Removing…", Cancel and close disabled).
4. Crop: the lesson restart dialog, idle (the longer body).
5. Crop: a dialog with the error banner and the focus ring on the danger button (a state of the changed component).

The shot list keeps 5 shots and gains the two crops (D27). The centred dialog grows by the error row (a shared `src/ui/Dialog` behaviour, a comment on #869, not changed here). No before shot: the new button is added, the replaced banner of R4-S13 needs none.
