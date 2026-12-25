# Design: review answers on the teacher's results page

## Context

The results page (`pages/StudentResultsPage.tsx`) lists answered items through
`ui/AnswerResultItem.tsx`; its loader is `pages/useStudentResults.ts`, its API module
`api/studentResults.ts`, which today drops `submittedAt`, `checkedAt`, `comment` and
`commentedAt`. Voice, photo and written answers already show through each type's `AnswerResult`
and `/api/media/{id}` (access checked by the backend, `answers` R9-S4; no other way is added).
The endpoints of `answers` R10, R12 and R14 exist. No new dependency, no migration, no new or
changed token, radius or shadow, no edit under `.agents/design/`.

## Decisions

D numbers are those of the proposal's Clarifications, where each is stated in full.

| # | Decision | Reason |
|---|----------|--------|
| D1 | Three buttons; shown by `result` and `checkedAt` | the issue's data rule; no list of types in the UI; `Button` has no pressed style, and radios would send on arrow keys |
| D2 | Controls after the answer, outside the item boundary; status line below the control that acted (D38) | read, judge, comment; a broken `AnswerResult` must not block the review; `AnswerResult` is shared with students |
| D3 | `aria-disabled` while pending | native `disabled` drops focus; precedent `web-course-students` R3-S6. Engineer must look |
| D4 | One request per row | rows are independent answers |
| D5 | Inline editor, no autosave | each save notifies the student |
| D6 | No client check, no `maxLength` | the backend owns the rules; a silent cut of pasted text is worse |
| D7 | Dialog closes on confirm; failure in the row | the issue wins over the design code (E1). Engineer must look |
| D8 | Ask before unsaved text is lost | checklist "warn before navigation with unsaved changes" |
| D9 | Re-read on `ANSWER_CHANGED`, keep the draft | there is no single-row GET; the typed text is the teacher's |
| D10 | 404 means read again; other failures change nothing | precedent R3-S10, R12-S7, R12-S8 |
| D11 | The whole list in `List`/`ListItem` | no new CSS; the endpoint caps it at 200 |
| D12 | Real `href`; same lesson handled in place | new tab and pasted address work; a same-path navigation would move focus to the `h1` |
| D13 | List fetched with the answers | a later list would push items down after an anchor scroll |
| D14-D17 | See the proposal | |
| D18 | "Derived details" below are confirmed | main agent, on the engineer's delegation |
| D19 | A changed `submittedAt`, or a removed row with focus or a draft, is announced | a draft or a press must not go to another answer unseen |
| D20 | A list failure on a re-read replaces the list by its error | a stale count and stale links would mislead |
| D21 | The acted row keeps its place in the window | a second tap must not hit another button |
| D22 | No focus move when the teacher moved focus, save D19, D27 and D28 | several editors may be open |
| D23 | Failed re-reads after 404, repeated retries, no guard on not-found | "saved" would be false |
| D24 | Item heading in the names of field and row buttons | several editors give several equal names |
| D25 | D3 is listed under "Engineer must look" | it departs from the design code |
| D26 | Focus to the `h2` "To check" when its focused element is removed | never `<body>` |
| D27 | D26 only for the focused element; an exception to D22 | any other list change must not pull focus |
| D28 | A removed pressed button keeps the D3/D7 target | the new-answer alert must not leave focus on `<body>` |
| D29 | A removed row without focus or draft goes without a message | nothing of the teacher's is lost |
| D30 | Any focused row control a re-read removes passes focus on in its row | R10: never `<body>` |

D19 to D43 are decided by the main agent on the engineer's delegation.

### Loader and writes

- `api/studentResults.ts` reads `submittedAt` (kept as the received string, never parsed and
  formatted back), `checkedAt`, `comment`, `commentedAt`; adds `listUncheckedAnswers`,
  `setVerdict`, `takeBackVerdict`, `saveComment`, `removeComment`.
  Fallbacks for a missing or wrongly typed field: `submittedAt` `''`; `checkedAt`, `comment` and
  `commentedAt` `null`.
- `useStudentResults` reads answers, course and list with `allSettled`. A second function, the
  quiet re-read, reads the answers and the list only: it never sets `loading`, never clears the
  results, and applies an answer only if its generation is the newest. Its promise for every
  waiting row settles when the newest one does (D4).
- The list has its own generation, taken by the first load, every quiet re-read and the section's
  "Try again", so an older list answer never overwrites a newer one. A failed list request
  replaces the old list by the section error; a list 404 from any of the three is not-found (D20).
- When a re-read is applied, each row's `submittedAt` is compared with the one held: a changed one
  sets the row's new-answer alert; a missing row with a draft or focus sets the page alert, and
  its draft is dropped (D19).
- Keeping the acted row in place (D21): measure its pressed control (or the row) before the list
  changes and, in a layout effect, scroll the window by the difference, instantly. Browsers with
  scroll anchoring then measure no difference. Nothing is padded or reserved, so a page that
  cannot scroll that far moves the row. Not done when the re-read sends focus to the `h1` (D40).
- Rows are keyed by `itemId`, not by `itemId/index`, so a new item does not remount rows.
- Row state (pending, status, alert, draft) lives with the row's component or in a map by
  `itemId`; the page knows whether any draft differs from its saved comment (`''` if none).

### Leave guard

The page is inside the frame's `LeaveGuardProvider` and calls
`useLeaveGuardRegistration(unsaved && !notFound, ask)`; `ask` shows `DiscardChangesDialog`.
The not-found state shows no typed text, so leaving it asks nothing (D23). Rail, tab bar and
Profile menu already ask the guard. Verified in the code:

- `ui/BackLink.tsx` takes no `onClick` today; it gains an optional one passed to `TextLink`
  (which has `onClick`), and the page passes
  `(e) => guard.guardClick(e, () => navigate(studentHref))`.
- `ui/TitleBar.tsx` `back.onClick` receives the click event, so the page passes
  `(e) => guard.leave(() => navigate(studentHref), e.currentTarget)`.
- A "To check" link of another lesson calls `guardClick` with a `proceed` that navigates with the
  same state. A same-lesson link calls `preventDefault` on a plain click (`isPlainClick`) and
  does not ask.
- `DiscardChangesDialog` (`ui/DiscardChangesDialog.tsx`, moved from `pages/ItemDialogs.tsx`, D42) has a fixed body "this item": it gains an
  optional `body`, default unchanged.

### Anchor and focus

The target is the item's `h2` (`id="answer-<itemId>"`, `tabindex=-1`, `scroll-margin-top:
var(--space-group)`, instant scroll). Once per page instance, when the answers are first shown
and `location.hash` names an item: scroll to it, and move focus to it only if focus is on the
`h1` (true after an in-app navigation, false on a first load, D12).

### Derived details

These follow from the decisions and the design code's "focus moves to a named target"; they are
not numbered decisions. Confirmed by D18.

- Every focus move named here or in D3, D5, D7, D10 and D19 after a request happens only when the
  teacher has not moved focus meanwhile (D22). The exceptions are D27, D28, D30 and D19's move to the
  `h1`.
- After a 404 on a write whose re-read failed, the successful "Try again" is read as D10's
  re-read: row gone, the page alert; row there, the generic error.
- A row's "Try again" is `aria-disabled` while it runs; a failure keeps the message and focus.
- A successful "Try again" in the list section focuses the `h2` "To check".
- When a re-read removes the element of the "To check" section that has focus (a link or "Try
  again"), focus goes to the `h2` "To check"; otherwise a list change moves no focus (D26, D27). A
  list answer applied by a re-read also clears the pending flag of the section's "Try again".
- The new-answer alert moves no focus of its own; when a take back or a comment DELETE removes the
  focused pressed button, focus goes to "Mark correct" or "Add comment" (D28).
- Any other focused control of a row that stays and that a re-read removes passes focus to that
  row's "Mark correct" (a verdict control), "Add comment" or "Edit comment" (a comment control or a
  closed editor), else to its `h2` (D30).
- A successful "Try again" in a row focuses what the action would have focused (D3, D5, D7); after
  `ANSWER_CHANGED`, the row's `h2`.
- A row stays pending while any re-read it started runs, also the one after `ANSWER_CHANGED` or
  404.
- After a 204 with a failed re-read the editor stays with the sent text, which is not unsaved, and
  closes when a read shows the saved comment.
- Text typed while a save is pending is kept: the editor closes only if the field still holds the
  sent text.
- Row alert and "Saved." are cleared by the row's next action (not the failed re-read, D35);
  the new-answer alert stands in place of "Saved." (D19).
- A failed re-read's alert also ends when any newer read of the answers is applied, as after a
  successful "Try again" (D39).

## UI design

### Screens touched

The teacher's results page only. The student's pages do not change.

### Layout (desktop and 360 px)

`Page layout="lesson"`. Gaps: `--space-section` between items, `--space-group` inside a row,
`--space-button-gap` in `ButtonRow`.

```
Back: Anna Smith
Results: Greetings                         h1
To check                                   h2
Answers to check in this course: 2         muted
  [Describe your room]                     accent link
  Greetings                                muted
  Sent December 2, 2026                    muted
Describe your room                         h2
(clock) Waiting for the teacher
<answer: player, photos or text>
[Mark correct] [Mark not correct] [Take back verdict]
Saved.                                     live line / alert after a verdict
+ Add comment     or   comment box, Edit / Remove
                  or   field, counter, [Save] [Cancel]
Saved.                                     live line / alert after a comment save or removal
```

At 360 px: one column, button rows wrap, the field is full width, long titles wrap, no horizontal
scroll, a focused target is not under the tab bar.

### States per screen

| State | What shows |
|---|---|
| loading | "Loading…" only, one for answers, course and list |
| page failed, not found | unchanged; no "To check" |
| ready, no answers | "To check" section and "No answers yet." |
| list empty | "Nothing to check.", no count line |
| list failed | `ErrorWithRetry` (secondary) in the section; items shown |
| list capped | the capped count line |
| gone answer | danger page alert, the row removed |
| row, field error | the field in its error look, the message under it |
| row, needs a verdict | secondary "Mark correct", "Mark not correct"; quiet "Add comment" |
| row, verdict set | the same and muted "Take back verdict" |
| row, auto-checked | comment controls only |
| row, comment saved | box, muted "Edit comment", "Remove comment" |
| row, editor | `TextArea` (rows 4, counter), primary "Save", secondary "Cancel" |
| row, pending | the row's actions `aria-disabled` and dimmed, words unchanged, "Saving…" |
| row, success | "Saved." |
| row, failed | danger banner below the control that failed; "Try again" after a failed re-read |

### Copy

Keys under `lessonResults.review` in `en.json` and `ru.json`. `{{title}}` is the item heading.
Russian one-letter words take a non-breaking space after them.

| key | en | ru |
|---|---|---|
| markCorrect / markCorrectFor | Mark correct / Mark correct: {{title}} | Отметить как верный / Отметить как верный: {{title}} |
| markWrong / markWrongFor | Mark not correct / Mark not correct: {{title}} | Отметить как неверный / Отметить как неверный: {{title}} |
| takeBack / takeBackFor | Take back verdict / Take back verdict: {{title}} | Отменить оценку / Отменить оценку: {{title}} |
| saving / saved | Saving… / Saved. | Сохранение… / Сохранено. |
| addComment / addCommentFor | Add comment / Add comment: {{title}} | Добавить комментарий / Добавить комментарий: {{title}} |
| editComment / editCommentFor | Edit comment / Edit comment: {{title}} | Изменить комментарий / Изменить комментарий: {{title}} |
| removeComment / removeCommentFor | Remove comment / Remove comment: {{title}} | Удалить комментарий / Удалить комментарий: {{title}} |
| comment / commentOn | Comment / Comment from {{date}} | Комментарий / Комментарий от {{date}} |
| counter | {{n, number}} of {{max, number}} | {{n, number}} из {{max, number}} |
| save / cancel | Save / Cancel | Сохранить / Отмена |
| commentFor (aria-label) | Comment: {{title}} | Комментарий: {{title}} |
| saveFor / cancelFor (aria-label) | Save: {{title}} / Cancel: {{title}} | Сохранить: {{title}} / Отмена: {{title}} |
| tryAgainFor (aria-label) | Try again: {{title}} | Повторить попытку: {{title}} |
| tooLong | Use at most 2,000 characters. | Не больше 2000 символов. |
| removeTitle / removeBody | Remove the comment? / The student will no longer see it. | Удалить комментарий? / Ученик больше не увидит его. |
| keep | Keep comment | Оставить комментарий |
| discardBody | The unsaved comment will be lost. | Несохранённый комментарий будет потерян. |
| answerChanged | The student sent a new answer | Ученик отправил новый ответ |
| answerGone | This answer no longer exists. The list has been updated. | Этого ответа больше нет. Список обновлён. |
| reloadFailed | Your change is saved, but the answers could not be reloaded. | Изменение сохранено, но обновить ответы не удалось. |
| answersReloadFailed | The answers could not be reloaded. | Не удалось обновить ответы. |
| toCheck.title | To check | На проверку |
| toCheck.count | Answers to check in this course: {{count, number}} | Ответов на проверку в этом курсе: {{count, number}} |
| toCheck.capped | Answers to check in this course: 200 or more. The oldest 200 are shown. | Ответов на проверку в этом курсе: 200 или больше. Показаны 200 самых старых. |
| toCheck.sent | Sent {{date}} | Отправлено: {{date}} |
| toCheck.empty / toCheck.loadFailed | Nothing to check. / The list to check could not be loaded. | Проверять нечего. / Не удалось загрузить список на проверку. |

Reused: `ui.tryAgain`, `ui.loading`, `errors.*`, `fieldErrors.REQUIRED` and `INVALID_FORMAT`,
`items.discard.title`/`cancel`/`confirm`, `studentLesson.result.*`, catalogue type names. The
table has no "Removing…": the dialog closes at once (D7). If an existing key already holds a
string, it is reused. The aria-label of a "To check" link, "{item}: {lesson}", has no key (D31).

### a11y

- Order: list links, then per item its answer, "Mark correct", "Mark not correct", "Take back
  verdict", comment controls.
- Native buttons, links and `textarea`; no key handlers added.
- Names of row buttons, of the comment field and of the row's "Try again" carry the item heading;
  visible words start the name (D24).
- Two untitled items of one type and lesson give the same link name in "To check"; the sent date
  beside the link tells them apart (accepted, D24).
- Pending: `aria-disabled="true"`, no `disabled`, no `aria-busy`, presses ignored.
- One `role="status"` per row, always rendered; errors are `role="alert"`.
- Field: `aria-invalid` and `aria-describedby`; focus to it after a refusal.
- Focus targets: D3, D5, D7, D10, D12, D19 and "Derived details"; never `<body>`, and, save the
  exceptions named there, not moved when the teacher moved it.

### Components and tokens

Reused: `Section`, `ResultLine` (without `checkedAt`), `TeacherComment`, `TextArea`, `Button`,
`ButtonRow`, `List`/`ListItem`, `TextLink`, `Text`, `StatusMessage`, `ErrorWithRetry`, `Dialog`,
`DiscardChangesDialog`, `PageIntro`.

Changed, additive: `AnswerResultItem` (a slot after the item boundary, and the heading's id and
ref), `Section` (id), `TeacherComment` (a label of its caller), `BackLink` (`onClick`),
`DiscardChangesDialog` (`body`), `TextArea` (accessible name), `ErrorWithRetry` (retry's
accessible name), `Button` (`ariaDisabled` also for `primary` and `quiet`, with
the existing `.dimmed` label and `--opacity-disabled`).

New: small composition components in `src/ui` for the row's review block and the list (pages set
no `className`). Tokens: existing only; new tokens: none.

### Visual plan

- Page, ready: primary the `h1`; then `h2` "To check", muted count line, `List` of links; then the
  items. Primary content is each answer. Density as the lesson layout.
- List entry: accent link, muted lesson title, muted "Sent {date}", each on its own line, no
  middle dots.
- Row, needs a verdict: `h2`, result line (clock, neutral), answer, secondary mark buttons, quiet
  `plus` "Add comment". No primary.
- Row, verdict set: result line (right or wrong) with no date line, the same buttons and muted
  "Take back verdict".
- Row, auto-checked: comment controls only.
- Row, comment saved: `TeacherComment` box (`--color-surface-sunken`), muted "Edit comment",
  "Remove comment".
- Row, editor: `TextArea`, primary "Save" and secondary "Cancel"; field error under the field;
  saving keeps the words, both `aria-disabled` (D3).
- After an action: when the list above changes, the acted row stays where it was in the window,
  by an instant scroll, no animation and no reserved space (D21).
- Row, pending or failed: button label and edge dimmed (`--opacity-disabled`), muted live line;
  danger banner below the control that failed.
- Dialogs: existing `Dialog`, safe choice first, danger second.
- List states: empty is muted text; failed is `ErrorWithRetry` secondary; capped is the muted
  count line.

### Live-check items

Route `/teacher/courses/{c}/students/{s}/lessons/{l}`, teacher account.

1. `ru` at 1280 and 360: list, row with all three verdict buttons, open editor, both dialogs.
   Reason: locale and width are not shot.
2. `en` at 360: the same, plus button wrapping and no horizontal scroll.
3. A real voice recording plays and photos open in a new tab as the teacher (both locales).
   Reason: media and cookies.
4. Keyboard only: list link same lesson and other lesson, verdict, take back, add, edit and remove
   a comment; focus visible and never on `<body>`; Safari too.
5. Screen reader: "Saving…" and "Saved.", the new-answer alert, button names with titles.
6. Two windows: the student resubmits, the teacher saves (`ANSWER_CHANGED`, draft kept); the
   student's answer is removed (404).
7. 200% zoom; a long list on the phone; the anchor target clear of the tab bar.
8. Reload with unsaved text shows the browser prompt; a rail link asks "Discard changes?".

### Shot list

Desktop 1280x800, `en`.

1. Full: "To check" (entries of two lessons) above an unchecked voice answer. The main new layout.
2. Full: a photo answer with a verdict and a saved comment. Result, verdict and comment together.
3. Full: a row with the editor open, text typed, counter.
4. Full: "Nothing to check." above an auto-checked item with no verdict buttons.
5. Crops: verdict pending, on a row without a comment; row failure banner; new-answer alert with
   the draft kept; field error (blank); list load failure with retry; remove dialog; discard
   dialog. One each per new state.
6. Before (1 full): today's page with an unchecked answer.
7. Crops, one each. Forced states come from `page.route`.
   - "Saved." on a row: the success state.
   - "Your change is saved, but the answers could not be reloaded." with "Try again": a new row
     failure with its own text and button.
   - "The answers could not be reloaded." with the new-answer alert and "Try again": two banners
     stacked.
   - The gone-answer page alert: the only new page-level banner.
   - The capped count line (200 entries): the longest count line.
   - The editor while saving: the new `aria-disabled` look of `primary` "Save". The quiet one
     shows in the verdict pending crop ("Add comment").
   - A failed comment save: the banner below "Save" and "Cancel" (`row-comment-failed.png`).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons...)" (`design-code.md#Space and shape`)
- "Primary: accent fill... one primary per group. Secondary: surface fill, control border. Quiet: transparent, text colour, hover fill." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "Create and page-level quiet actions are icon + word in text colour... Their icon is `plus`." and "Edit actions ... are words only, in muted text colour" (same)
- "Danger (red) text is only for admin account actions... Delete is a muted, non-red word button... the danger button appears only for the destructive confirmation inside that dialog." (same)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form... `aria-busy=\"true\"`, and its width does not change" (`design-code.md#States`), departed from by D3 (precedent R3-S6)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border... `aria-invalid=\"true\"` and `aria-describedby`. A form-level error is a banner." (same)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets" (same)
- "A list of unknown height reserves no space: the content grows downward." (same)
- "The safe choice comes first... First focus skips the head close button and goes to... the safe choice when there are no fields... Its request error is a banner under the footer buttons" (`design-code.md#Components/Dialog`), the request-error part departed from by D7
- "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`." (`design-code.md#Components/Banner`)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" (`design-code.md#Accessibility`)
- "After a form request ends... focus returns to the control that had it when the request started... nothing is restored when the person moved focus" (same)
- "At 360 every page fits without horizontal scroll" and "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping... not by truncating." (`design-code.md#Layout and screens`)
- "action buttons are verbs in the infinitive... A busy label on a button is a noun too" (`design-code.md#Copy and languages`)
- "Sentence case... neutral tone, second person, no apologies" (`project-rules.md#Resolved conflicts`, C1, C10); "Never add key handlers to a `<button>`" (C7); controls use `--control-height` (C9)
- "Destructive actions need a confirmation in a native `<dialog>`... or an undo window" and "Warn before navigation with unsaved changes" (`checklist.md#Rules`)
- "Don't truncate: body text, important information... error messages." (`refactoring-ui-patterns.md#Text wrapping and truncation`)
- "Use one appropriate atomic status message" for async updates, without moving focus (ui-ux-pro-max ux "Contextual Live Badge Updates"); "An async... update needs `aria-live`" (`checklist.md#Rules`)
- "Is there one clearly primary element per screen"; "Is there no... label above content that adds nothing" (`visual-criteria.md#1. Hierarchy`, `#7. Generic AI defaults to avoid`)

## Engineer must look

- D3: pending buttons are `aria-disabled` with unchanged words, not the "Loading" grammar of
  `design-code.md` "States" (precedent R3-S6).
- D7: the remove dialog closes on confirm and a failure shows in the row, not in the dialog.

## Existing tests this change edits

The page makes one more request (`answers/unchecked`) and shows new controls and an `h2`. No THEN
of an unmodified scenario is weakened; a fresh reviewer checks this diff (D17). Paths under
`frontend/`; verified by grep on 1acaa68c2.

| Test file | Why |
|---|---|
| `src/api/studentResults.test.ts` | the expected mapped entries gain the four fields with their fallbacks ("Loader and writes") |
| `src/pages/StudentResultsPage.test.tsx` | the backend stub needs the list route; `h2` lists gain "To check"; R5-S4 and R5-S8 expectations; R6 control expectations |
| `src/pages/useStudentResults.test.tsx` | the loader reads the list; the default stub answers 500 |
| `src/i18n/copyRules.test.ts` | its list of values with a number and a unit gains `lessonResults.review.tooLong` (D34) |
| `src/frame.test.tsx` | R36-S11's `teacherPages` needs the list route, or a second alert appears |
| `src/items/reorder/Result.test.tsx` | R6-S8 renders the teacher page and `serve` answers 401 on an unknown route |
| `e2e/studentResults.spec.ts` | `h2` lists and counts, the R6-S1, S2, S6 "no control" assertions, the R5-S4 request list, the R5-S14 Tab order |
| `src/confirmationDialogs.test.tsx`, `src/moreMenu.test.tsx`, `src/pages/ItemDialogs.test.tsx` | import path of `DiscardChangesDialog` only (D42) |
| `e2e/studentResultsAttempts.spec.ts` | from `main` (PR #1107): the R15-S1 entry text ends with "Add comment" (D37) |
| `e2e/errorBanner.spec.ts` | the results site must also route the list request (else a real 404 shows not-found) |
| `e2e/itemVoiceRecordingDevice.spec.ts` | R4-S3 asserts no `button, input, textarea` in the section: narrow to the "Sent recording" group (D15) |

Run and expected to pass unchanged (edit only if one fails, and name it in the PR):
`e2e/itemFreeTextAnswer.spec.ts`, `itemNumericAnswer`, `itemTestAnswer`, `itemTrueFalseAnswer`,
`itemPhotoAnswer`, `itemVoiceRecording`, `answerResultLayout`, `studentResultsRow`,
`linkStateUsers`; `src/pages/StudentLessonsPage.test.tsx`.

## Risks

- A re-read remounts rows and loses a typed comment: rows keyed by `itemId`, the re-read never
  blanks the page (R8-S6, R7-S9).
- `DELETE` after a resubmit answers 204 while the row shows the old answer: the re-read corrects
  it.
- A paste over 64 KiB gets 413 and only the generic error; the counter shows the cause.
- With 200 entries the list is long on a phone; a "Show all" can be added later.
- The list covers this course only (`answers` R14); other courses would need backend work.
- Browser Back drops unsaved text (#666).
- A row heading focused by a re-read can end out of view on a long page (D43, #580).

## Migration Plan

None: no Flyway migration, no backend or data change.
