# Design

## Context

The page is the teacher's side of `homework` R7 and R8 (the API exists). It reuses the review
machinery of #481 on a homework instead of one lesson. Decisions: proposal.md "Clarifications"
(D1-D36). Scenario IDs below are of `web-homework`. No new dependency, no Flyway migration, no
backend change.

## Data and reuse (D17)

- Route `/teacher/courses/:courseId/students/:studentId/homework/:homeworkId`, teacher only,
  beside the list route in `App.tsx`.
- `api/homework.ts`: a strict reader of the one homework with `createdAt`, `reviewComment`,
  `reviewCommentAt` and per item `lessonId`, `state` and `answer` (mapped with `toResult`,
  exported from `api/studentResults.ts`); the state `PUT`, `return` and `complete`. The item
  reader shared with the edit dialog must not require `answer`: `PATCH` and item `DELETE`
  answers lack it.
- New hook `useHomeworkReview` with the generation and `settle` contract of `useStudentResults`
  (`reread` returns `ok`, `failed` or `notFound`; the newest read wins). The results page's loader
  and behaviour are not touched. It reads the homework and the course together; a course failure
  is tolerated. Any newer applied read, whoever started it, ends every reload alert, as
  `endReload` of `useRowReview` does, and after a 204 of return or complete sets the success
  status line (D28).
- Shared without copies: `AnswerResultItem`, `AnswerReview`, `CommentReview`, `useRowReview`,
  `LeaveGuard`, `DiscardChangesDialog`, `Dialog`, `StatusBadge`, `homeworkStatus.ts`,
  `homeworkLabels`, `ownLinkState`.
- Shared parts are extended with no behaviour change for their present users (D32):
  `AnswerResultItem` gets an optional item number, an unanswered mode (no result line, no answer
  body) and a slot between the heading and the result for the lesson line and state badge
  (`children` render after the answer); `Section` and `TitleBar`/`Title` take a title whose
  teacher-written part carries `lang` (today a `string`); `HomeworkHead` gets an optional course,
  the instruction's `lang` and an optional student. Numbers, fallback names, labels and
  accessible names carry no `lang` (D23). The draft and leave-guard state of `StudentResultsPage` moves to a shared hook without
  behaviour change. `AnswerReview` gets the numbered heading as its `title`, so that names of two
  untitled items differ.
- The verdict and comment writes use the item's `lessonId`; their `reread` is the homework `GET`.
- The state control has its own request state; it and `AnswerReview` call the one `reread`.
- Focus after a re-read (D27): only when the focused element is removed or natively disabled by
  it; inside an item to its `h2`, in the closing block to the `h1`; the named targets of
  `web-course-students` R7, R8 and of D9-D11 stand. `AnswerReview` rescues only answered items
  (`closest('section')`), so the state control covers unanswered items and the closing block
  covers itself. The `h1` move for a removed answer (R7-S13) looks only at the answer, verdict
  and comment parts, not at "Done" and "Send back" (unlike `row.contains(activeElement)`).
- The closing block stays mounted while its dialog is open, so that no other read closes it
  (D28).
- F6 (`EditHomeworkDialog.tsx`, D15): `PATCH` 404 branch
  `const hw = await readAfterGone(); if (hw && take(hw.items)) stop(usual)`; `DELETE` 404 branch:
  after `readAfterGone`, `if (!take(homework.items)) return`, then if the item is still there
  `stop(usual)` and return, else go on.

## UI design

### Screens touched

The new teacher homework page; the teacher's homework list (the title becomes a link); the edit
dialog (behaviour of the F6 fix only, no visual change). The student's pages do not change.

### Layout (desktop and 360 px)

`Page layout="lesson"`, one reading column.

```
Back: Homework
Week 1                                        h1
Student: Anna Smith · English B1 · Due ...    muted, then the status badge
<status note: new, returned, completed>
<overall comment box, when there is one>
<instruction>

1. Fill the gaps                              h2
Lesson: Greetings                             muted
[Hidden from students]  [(icon) Not marked]
result line, attempts
<answer>                     or   Not answered
[Mark correct] [Mark not correct] [Take back verdict]
<comment block>
------------------------------------------------
[Done] [Send back]                            on review only
Saved. / alert
...
------------------------------------------------
Items done: 1 of 3                            on review only
[Send back to the student] [Complete]
<reason of the disabled button>
```

At 360 and 320 px: one column, the title bar in place of the back link, button pairs wrap, the
closing buttons full width and stacked, no horizontal scroll, a focused target not under the tab
bar.

### States per screen

| State | What shows |
|---|---|
| loading | back control, h1 "Homework", "Loading..." |
| load failed | `ErrorWithRetry` (secondary) |
| not found | danger banner, link "Go to homework" |
| empty | a homework has at least one item, so there is no empty state |
| on review | items with state badge and buttons, closing block |
| new, returned, completed | one neutral note, no state buttons, no closing block; badges not in `new` |
| item, unanswered | "Not answered"; state buttons stay |
| item, pending | state buttons `aria-disabled`, words unchanged, "Saving..." |
| item, success / failed | "Saved." / alert under the buttons, "Try again" after a failed re-read |
| closing button unmet | natively `disabled` with a visible reason, in held states too |
| closing buttons during a state write or its reload alert | the met one `aria-disabled`; the unmet one stays natively `disabled` with its reason |
| dialog, pending (the `POST` and its re-read) | busy label, field and buttons disabled; no other read closes it |
| dialog, field error / failed / unknown | error under the field / alert above the footer |
| success | dialog closed, status line at the top |
| 204, re-read failed | reload alert and "Try again" in the closing block; state buttons and the met closing button `aria-disabled`, the unmet one natively `disabled` with its reason; verdict and comment usable |
| refusal or closing 404, re-read failed | dialog closed; alerts and "Try again" at the top; the same lock |
| a newer applied read | ends every reload alert; after a 204 the success status line |
| page message | one at a time; a press of a state button, a closing button or a dialog's confirm clears it; the status region stays mounted |

### Copy

Namespace `homeworkReview` in `en.json` and `ru.json`, except the three `errors.*` codes, which go
with the other API codes. Where a row says "reuse", or the key exists, the existing key is used.
Russian one-letter words take a non-breaking space after them. Also reused:
`lessonResults.review.*` (rows, `counter`, `tooLong`, `saving`, `saved`, `discardBody`,
`answerGone`, `answerChanged`, `reloadFailed`), `homework.status.*`, `studentHomework.due` and
`overdue`, `homeworkPage.loadFailed` ("The homework could not be loaded."), `items.hidden.label`,
`errors.generic`, `ui.loading`, `ui.tryAgain`. The busy labels join the list of
`i18n/busyLabels.test.ts`.

| key | en | ru |
|---|---|---|
| back | Back: Homework | Назад: Задания |
| titleFallback | Homework | Задание |
| student | Student: {{name}} | Ученик: {{name}} |
| notAnswered | reuse `homeworkPage.state.notAnswered` | «Нет ответа» |
| lesson | reuse `homeworkPage.lesson` | «Урок: {{title}}» |
| state.todo / done / redo | Not marked / Done / Sent back | Не отмечено / Принято / На доработку |
| done / sendBack (item buttons) | Done / Send back | Принять / Вернуть на доработку |
| doneFor / sendBackFor | Done: {{title}} / Send back: {{title}} | Принять: {{title}} / Вернуть на доработку: {{title}} |
| returnOpen | Send back to the student | Вернуть ученику |
| complete | Complete | Завершить |
| progress | Items done: {{done}} of {{total}} | Принято элементов: {{done}} из {{total}} |
| needOpen (send back disabled) | To send back, at least one item must not be done. | Чтобы вернуть, хотя бы один элемент не должен быть принят. |
| needDone (complete disabled) | To complete, mark every item done. | Чтобы завершить, примите все элементы. |
| note.new | The student has not sent this homework yet. | Ученик ещё не отправил это задание. |
| note.returned | Sent back to the student. You can mark items again after they send it. | Задание возвращено ученику. Отмечать элементы можно после повторной отправки. |
| note.completed | Completed. These are the student's current answers; they can differ from the ones you reviewed. | Задание выполнено. Здесь текущие ответы ученика, они могут отличаться от проверенных вами. |
| overall / overallOn | Overall comment / Overall comment from {{date}} | Общий комментарий / Общий комментарий от {{date}} |
| dialog.returnTitle / completeTitle | Send the homework back? / Complete the homework? | Вернуть задание? / Завершить задание? |
| dialog.returnBody | Items to redo: {{count, number}}. The student can change those answers and send the homework again. | Элементов на доработку: {{count, number}}. Ученик сможет изменить эти ответы и отправить задание снова. |
| dialog.completeBody | The student can no longer send this homework. This cannot be undone. | Ученик больше не сможет отправить это задание. Отменить это нельзя. |
| dialog.replaces | Your earlier overall comment is removed unless you write a new one. | Прежний общий комментарий будет удалён, если не написать новый. |
| dialog.unsaved | Some item comments are not saved. The student will not see them. | Часть комментариев к элементам не сохранена. Ученик их не увидит. |
| dialog.field | Comment for the student (optional) | Комментарий для ученика (необязательно) |
| dialog.keep | Keep reviewing | Продолжить проверку |
| dialog confirm buttons: reuse returnOpen / complete (D8) | Send back to the student / Complete | Вернуть ученику / Завершить |
| dialog.returning / completing | Sending back… / Completing… | Возврат… / Завершение… |
| dialog.returnFailed / completeFailed | The homework could not be sent back. Try again. / The homework could not be completed. Try again. | Не удалось вернуть задание. Попробуйте ещё раз. / Не удалось завершить задание. Попробуйте ещё раз. |
| dialog.returnUnknown | No answer came from the server. The homework may have been sent back. Trying again is safe. | Сервер не ответил. Возможно, задание уже возвращено. Повторить безопасно. |
| dialog.completeUnknown | No answer came from the server. The homework may have been completed. Trying again is safe. | Сервер не ответил. Возможно, задание уже выполнено. Повторить безопасно. |
| returned / completed (status line) | Homework sent back to the student. / Homework completed. | Задание возвращено ученику. / Задание выполнено. |
| errors.HOMEWORK_NOT_ON_REVIEW (global) | This homework is no longer on review. | Задание больше не на проверке. |
| errors.HOMEWORK_ITEMS_ALL_DONE (global) | Every item is done, so the homework cannot be sent back. | Все элементы приняты, поэтому вернуть задание нельзя. |
| errors.HOMEWORK_ITEMS_OPEN (global) | Some items are not done, so the homework cannot be completed. | Не все элементы приняты, поэтому завершить задание нельзя. |
| errors.itemGone | This item is no longer in this homework. The page has been updated. | Этого элемента больше нет в задании. Страница обновлена. |
| reloadFailed / homeworkReloadFailed | Your change is saved, but the homework could not be reloaded. / The homework could not be reloaded. | Изменение сохранено, но обновить задание не удалось. / Не удалось обновить задание. |
| notFound | This homework is not available. It may have been deleted, or the student unassigned. | Это задание недоступно. Возможно, его удалили или ученика открепили. |
| toList | Go to homework | К заданиям |
| stateRetryFor (name of an item's "Try again") | Try again: mark of {{title}} | Повторить попытку: отметка, {{title}} |
| homeworkRetryFor (name of the closing block's "Try again") | Try again: homework | Повторить попытку: задание |

### a11y

- Order: back control, then per item the answer's controls, verdict buttons, comment controls,
  "Done", "Send back"; then the closing buttons (R10-S3).
- One `h1`, one `h2` per item. State is icon and word, never colour alone.
- Names: "Done: 1. {heading}", "Send back: 1. {heading}"; verdict and comment names carry the
  numbered heading.
- Pending item: `aria-disabled="true"`, no `disabled`, no `aria-busy`, presses ignored; one
  `role="status"` per item's state control, always rendered; errors are `role="alert"`.
- A closing button whose condition is unmet: native `disabled`, reason named by
  `aria-describedby`, also while the closing block is held. A closing button whose condition is
  met, held by a state write or a failed re-read: `aria-disabled`, so that a dialog can return
  focus to it (D36).
- "Try again" names (D33): "Try again: mark of {numbered heading}" in an item, "Try again:
  homework" in the closing block; they stay apart from `AnswerReview`'s "Try again: {title}".
- Dialog: native `<dialog>`, first focus on the field, Escape ignored while pending.
- Focus targets: R7-S13, R8-S5, R8-S6, R8-S10, R9-S4, R9-S6, R9-S8 to S10, R9-S12, R9-S17;
  never `<body>`, and not moved when the teacher moved it.

### Components and tokens

Reused: `Page`, `TitleBar`, `BackLink`, `HomeworkHead`, `Section`, `AnswerResultItem`,
`AnswerReview`, `CommentReview`, `TeacherComment`, `TextArea`, `Button`, `ButtonRow`,
`StatusBadge`, `StatusMessage`, `ErrorWithRetry`, `Dialog`, `DiscardChangesDialog`, `TextLink`,
`Text`. New, in `src/ui` (pages set no `className`): the item-state control, the closing block,
the closing dialog. Tokens: existing only; new tokens: none.

### Visual plan

All states: `Page layout="lesson"`, `--reading-width` column on `--color-surface`; tokens reused only, none new; density as the results page.
- **Head.** Primary: h1 `--text-title`. Secondary: status `StatusBadge` and status note (`StatusMessage` neutral). Tertiary: meta line (student, course, due; `--text-small` muted; overdue weight strong). Then overall comment (`TeacherComment` box), instruction (`--text-reading`, course `lang`). Gaps `--space-block`, `--space-section` before items.
- **Item.** `Section`: h2 `--text-large` with number; muted lesson line; badges; result line; answer; then verdict `ButtonRow`, comment block, gaps `--space-group` (as today). Sections `--space-section` apart.
- **State group (on review).** Top border `--color-divider`, `--border-width`, padding-top `--space-group`; "Done" and "Send back" secondary, `--space-button-gap`; status line and alert under them.
- **Unanswered.** Muted "Not answered" line in place of result and answer.
- **Closing block (on review).** After the last item, `--space-section` above, divider; muted tabular "Items done: n of m"; `ButtonRow`: "Send back to the student" secondary, "Complete" primary; the reason line in `--text-small` muted under the row. Below `64rem` full width, stacked.
- **Dialogs.** `--dialog-width`; title, body in `--color-text`, field, counter, footer right-aligned (column when narrow); errors above the footer.
- **new/returned/completed.** Same, without state group and closing block; one neutral note; `completed` badge success.
- **Loading / failed / not found.** As the results page: "Loading…"; `ErrorWithRetry` secondary; danger banner and a `TextLink` to the list.
- **List (`TeacherHomeworkPage`).** Title becomes accent underlined link; nothing else changes.
- Left out by name: nothing.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/teacher/courses/:c/students/:s/homework/:h`, teacher, ru, 360 and 320 px | on review: items with long Cyrillic titles, comment editor open, closing block | phone width not shot |
| same, ru, 360 px | return and complete dialogs with 2,000 characters and the software keyboard | phone width; keyboard not reproducible in shots |
| same, en, 360 px, keyboard | focused row and closing buttons clear of the tab bar (WCAG 2.4.11) | behaviour, not a picture |
| same, teacher, en, desktop | voice and photo answers play and open; student restarts an answer in another window | needs two sessions |
| same, teacher, ru, desktop | `new` and `returned` notes, overdue line | other locale |
| `/teacher/courses/:c/students/:s/homework/:h`, teacher, ru, 360 px, homework read failing | reload alerts with "Try again" in an item, the closing block and the page top | phone width; needs a forced failure |
| `/teacher/courses/:c/students/:s/homework`, teacher, ru, 320 px | long title link wraps in all four statuses | phone width |

### Shot list

Desktop 1280x800, en.

| # | Shot | Reason |
|---|---|---|
| 1 | Full: `on review`, head with earlier overall comment and instruction, first items ("Not marked", "Done", "Sent back") | the main new screen and the three badges |
| 2 | Full: `on review`, scrolled to the end: unanswered item, closing block with "Complete" disabled and its reason | the unanswered item and the closing block in place |
| 3 | Full: `completed` with its note and no decision controls | the read-only variant |
| 4 | Full: the teacher's homework list with title links, all statuses (before shot: one row from `main`) | the one visible change to an existing screen |
| 5 | Crop: state group with "Saving…", and with "Saved." | pending and success of the new control |
| 6 | Crop: state group with the refusal alert, and with the reload alert and "Try again" | its two kinds of alert and their spacing |
| 7 | Crop: return dialog with typed text and the two extra body lines, and with the field error | the tallest dialog; where a field error sits |
| 8 | Crop: return dialog with the request-error banner | where a failed or unanswered request shows |
| 9 | Crop: complete dialog pending ("Completing…") | busy label and locked controls |
| 10 | Crop: closing block with "Send back to the student" disabled, and with the reload alert and "Try again" (the unmet button natively disabled with its reason, the other `aria-disabled`) | the other disabled button; the locked state |
| 11 | Crop: page top with the success status line down to the first item's heading, and with the refusal alert, reload message and "Try again" | the two page-level messages; the `returned` note under the success line |
| 12 | Crop: head of an answered item that is hidden from students, with its state badge | the two badges in one row |

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "One accent, petrol `#155770`, used rarely, for actions and place, never for status" (`design-code.md#Direction`)
- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border. Quiet: transparent ... Danger: ... only for the destructive confirmation inside a dialog." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "`todo`, `send`, `right` are homework status"; "`right`, `wrong`, `clock` are answer results" (`design-code.md#Buttons, icons and tooltips/Icons`)
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons...)" (`design-code.md#Space and shape`)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (`design-code.md#Space and shape`)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form..., `aria-busy=\"true\"`, and its width does not change" (`design-code.md#States`). Departed from by the row and state buttons (D3).
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border ... `aria-invalid=\"true\"` and `aria-describedby`. A form-level error is a banner." (`design-code.md#States`)
- "First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields." "The safe choice comes first" (`design-code.md#Components/Dialog`)
- "A confirmation's ... request error is a banner under the footer buttons... Form dialogs stay centred, their errors above the footer." (`design-code.md#Components/Dialog`). Refusals here close the dialog and show in the page: the issue wins.
- "Icon (`--icon-size-small`) + word, `--text-small`, weight 600" (`design-code.md#Components/Badge`)
- "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`." (`design-code.md#Components/Banner`)
- "Never below `--text-small`... student content is never small." (`design-code.md#Type`)
- "Student reading text (lesson, homework, builder preview): `--text-reading` with `--line-height-reading`." (`design-code.md#Type`)
- "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping" (`design-code.md#Layout and screens`)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" (`design-code.md#Accessibility`)
- "Every sticky or fixed bottom bar ... reserves its height... (WCAG 2.4.11)." (`design-code.md#Accessibility`)
- "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language" (`design-code.md#Accessibility`)
- "action buttons are verbs in the infinitive; messages are in the imperative"; "A busy label on a button is a noun" (`design-code.md#Copy and languages`)
- "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." (`project-rules.md#Resolved conflicts`, C10)
- "Tokens only. Reuse an existing token first" (`project-rules.md#Resolved conflicts`, C3)
- "An action keeps the same name through the whole flow" (`frontend-design-copy.md#Writing in the interface`)
- "one primary action and one or two secondary ones, the rest grouped" (`critique-rubric.md#The working memory rule`)
- "Destructive actions need a confirmation in a native `<dialog>`" (`checklist.md#Navigation & State`)

## Existing tests this change edits (D18)

Paths under `frontend/`.

| Test | Why |
|---|---|
| `src/pages/TeacherHomeworkPage.test.tsx`, R4-S7 | the title is now a link; same scenario title, new checks |
| `e2e/teacherHomeworkFit.spec.ts`, R6-S4 (`rowStops`) | each row has a title link stop, the locked one too, and Enter on a title link opens its page |
| `src/pages/EditHomeworkDialog.test.tsx`, R5-S15, R5-S16 | extended with the new runs; no existing check removed |

## Merging main

After the last slice and before the full build, the final shots and the PR-level reviews, fetch
and, if `origin/main` moved, merge it into the change branch with a plain merge commit. A
mechanical conflict keeps both sides; a real clash of behaviour is not guessed: the issue parks
with the files named. After the reviews start, `main` is merged only when the engineer asks. Never
rebase, never force-push.

## Engineer must look

- D2: the issue's "only while the status is `on review`" is read as the buttons only; the state
  badge also shows in `returned` and `completed`.
- D10: the refusals of return and complete close the dialog and show on the page, while
  `design-code.md` "Dialog" keeps a confirmation's request error in the dialog; the issue wins
  (E1).
- D18: existing tests change because the approved text changes (table above).
- D3: pending state buttons are `aria-disabled` with unchanged words, not the "Loading" grammar of
  `design-code.md` "States" (as #481 D3).
- D1: the page takes neither the side panel nor the sticky bar that `design-code.md` gives the
  student's homework page and text pages.
- D1, D22: the course name in the head comes from the same course read as `lang`, so when that
  read fails the name is missing too, not only `lang`.
- D19: after "no longer on review" the typed closing comment is kept on the page but does not
  hold the teacher, so leaving loses it with no question.
- D25: the teacher sees "Sent back" / «На доработку» where the student's page says "To redo" /
  «Переделать»; in Russian the button reads «Вернуть на доработку» and the badge «На доработку».
- D26, D28: after a return, completion or refusal that cannot be read back, state and closing
  buttons stay locked until a read succeeds; a closing 404 then closes the dialog too, which
  narrows D21.

## Risks

- A re-read that remounts items would lose a typed comment: items keyed by `itemId`, the re-read
  never blanks the page (R7-S13).
- A return with the comment field empty removes the earlier overall comment: the dialog says so.
- A repeated return after an unanswered one applies again if the student re-sent meanwhile.
- A `POST` with no response or a 502 may still apply after the re-read showed `on review`, so
  the page claims no success and never that nothing was sent (D30).

## Migration Plan

None: no Flyway migration, no backend or data change.
