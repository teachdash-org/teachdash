# Design: the student does and sends a homework

## Context

The backend serves the read, the answer and the send (`homework` R4-R8, `answers`). The change is frontend only. Flyway migrations: none. New dependencies: none. See proposal.md.

## Goals / Non-Goals

Goals: `web-homework` R13-R16 and the changed R11, R12. Non-goals: the out-of-scope list of proposal.md.

## Decisions

### Route and API

- `/student/homework/:homeworkId` in `src/App.tsx`, inside `AppFrame`, under `RequireRole` `STUDENT`. The page is keyed by the id.
- `api/studentHomework.ts` gains `getHomework` and `sendHomework`. `getHomework` validates as R13-S21 lists: a malformed head or item throws, so a partial homework is never shown. The `answer` of an item is mapped by the same function as `listAnswers` (exported from `api/studentLessons.ts`); `content` stays `unknown`. `listMyHomework` and `getHomework` both require a parseable `createdAt` (D16).
- The untitled title is `homeworkDialog.untitled` with the date formatted as `homeworkLabels` does (`Intl.DateTimeFormat`, `dateStyle: 'long'`, browser zone; D17). The helper for that date is shared, not copied.
- Numbers are array index + 1.
- Item content language: `GET /api/student/courses` as `StudentLessonPage`, `lang` = target language, else instruction language, else the UI language; a failure shows nothing (D25).

### The answer frame

`ui/AnswerFrame.tsx` gains optional props. Without them it behaves and renders as today, so **the student's lesson page does not change**; its tests pass unedited.

| Prop | Use on the homework page |
|---|---|
| `readOnly` | adds to `locked`: unanswered items have no stored `locked` to read |
| `hideLockLine` | no "This item is in homework you sent" where the page status says it (D6) |
| `submitLabel`, `submitBusyLabel`, `submitVariant` | "Save" / "Saving…", secondary (D2) |
| `onUnsavedChange(itemId, unsaved)` | panel, bar and confirmation (D3, D8) |
| `onSaved(itemId, sent)` | a 200 counts as saved even when the re-read of the answers fails; `sent.submittedAt` gives "Redone" |

Today the frame reports only through `onStoredChange` (`answered`, `locked`, `none`), and only after a successful re-read; `locked` comes only from the stored entry or a 409; a 409 of any code is a lock (`NO_ATTEMPTS_LEFT` included, D18).

Each item binds `send`, `remove` and `reread` to the homework's `courseId` and its own `lessonId`.

**Unsaved.** A view reports a fitted value while mounting (`items/gapFill/entry.tsx:88-93` and the other answerable views), and voice and photo report nothing until the student acts, so "differs from stored" alone is wrong. The baseline is the value reported during the frame's mount, else the stored answer; it is taken again after "Answer again" and becomes the sent value after a 200. Unsaved = `answerBody(value)` differs from that of the baseline, `null` and `undefined` being the same. A save in flight stays unsaved until the 200 (D3).

### Item state

The page holds, per item, whether an answer is saved and its `submittedAt`: the last read, overridden by `onSaved` and `onStoredChange` since. In this order:

1. `available` false: "Not available now". No frame is rendered.
2. editable and unsaved: "Not saved".
3. `returned`: `done` is "Done"; else "Redone" when `submittedAt` is later than `sentAt`, else "To redo".
4. `completed` and `done`: "Done".
5. else "Answered" or "Not answered".

Editable (D19): status `new` or `returned`, not `locked`, and not a `done` item of a returned homework (the issue: `done` and locked items are read-only; R6 leaves a `done` item unlocked when a newer homework holds it). The lock line is hidden on `on review` and `completed` pages and on a `done` item of a returned one, whose badge says it; elsewhere a locked item shows it.

"Answered: n of m" and the unanswered line count available items by their saved answer; "Not saved" counts editable ones.

### Re-reads without losing typed values

The frames are keyed by `generation/itemId`. A re-read replaces the page's data: each frame gets a new `stored` object, which it already takes over while keeping the typed value (`AnswerFrame.tsx`, `seenStored`); views fit by counts and words, not by the identity of `content`. `generation` grows only after a successful send (204 or R14-S11) and when a re-read turns the page read-only, so inputs then show the stored answers and nothing typed looks sent (D20). Only the newest read is applied.

A re-read follows: `onStoredChange(.., 'locked')` (a 409 on a save or a restart), `recheck` (404 on a save), and every outcome of a send. `recheck` answers "gone" when the homework is 404 or the item is no longer available, else "there".

The frame's "Reload" (`answerInvalid`) and its restart that got 404 with the item still there are explicit reloads of one item: only that frame is remounted, as the lesson page remounts on "Reload". Without it the restart dialog would stay open.

Focus, when a re-read removes the focused control: the page read-only, to the status line; an item closed, to its question heading; the homework gone, to the h1. A locked item in a still editable homework keeps focus on its line.

### The send

`Dialog` with `useSubmit` and `useRefocusAfterError`, as `RestartDialog`; confirm is primary (not danger). Outcomes: 204 reads again and focuses the status line, announced by a `LiveStatus`; 409 closes, reads again, announces "already sent"; 404 closes and reads again; any other failure reads again, and when the homework is `on review` it counts as success (lost response), else (or if that read fails) the dialog shows the failure. A failed read after a 204 or a 409 shows the load error: the page's data is known to be stale.

### Layout

One DOM for both layouts: items, bar, then the panel. CSS container queries on `main` place the panel beside from 59rem (`--side-panel-now`); the elements that read it are not `main` itself. Below that the panel follows the text with its disclosure. Rendering one of two trees would remount the frames and lose a recording. The bar reserves `scroll-padding-bottom` with the effect of `SelectBar`, moved into a shared hook used by both.

### The list row

`ShortLinkHomeworkRow` gets a `to`: the title is a `Link`, its `::after` covers the row (D12).

### Tests by runner

Vitest proves R11-S1 to S6, S9 to S15, R12-S1, S2, R13-S1 to S12, S14 to S24, R14-S1 to S4 and S6 to S13, R15-S1 to S8, R16-S1 and S2. Playwright proves what needs layout, real focus or navigation: R11-S7 and S16 (the browser's zone), S8 (the row's hit area), R12-S3 to S5, R13-S13 (scrolled into view), R13-S25, R14-S5 (Escape and focus return on a real dialog), R16-S3 to S6.

## Existing tests this change edits

| File and line | Change | Reason |
|---|---|---|
| `frontend/src/pages/StudentHomeworkPage.test.tsx:72-85` | the fixture gains `createdAt` | D16 |
| same, `:181` (R11-S1) | rows hold a link; still no button, input, select or nav | R11-S1 |
| same, `:214-219` (R11-S3) | the created-date title | the engineer's comment |
| same, `:274-292` (R11-S8) | the row is a link, not plain | the engineer's comment |
| same, `:410-434` (R11-S13) | cases for `createdAt` added | D16 |
| same, `:499-533` (R12-S1) | `:531` expects «Задание от …» | D16, fallback |
| `frontend/src/api/studentHomework.test.ts:15-35` | fixture and expected objects gain `createdAt`; a rejection case | D16 |
| `frontend/e2e/studentHomework.spec.ts:7-27` | `createdAt` in `Entry` and `entry()` | D16 |
| same, `:237-300` (R12-S5) | Tab stops on each row link before the tab bar | D21 |
| `frontend/e2e/rail.spec.ts:1010` (R36-S29) | stub `GET /api/student/homework/5`, which now has a page; assertions unchanged | the new route |
| `frontend/src/i18n/busyLabels.test.ts:6-22` | the two new busy keys join the list | web-client R29-S5 |

The `studentHomework.untitled` key is removed. No assertion is dropped except those the changed R11-S3, S8 and R12-S5 replace.

## Open PRs

- #1094 changes `InlineSelect`, `InlineAnswerInput` and the gap-fill, dropdown, numeric and word-box files and the i18n bundles; #1098 changes `labelPictures/`, `ResultRows` and the bundles and does not edit `AnswerFrame`. Code only, no spec overlap; merge conflicts in the bundles keep both sides.
- `web-homework` R1 is in #1091 and R18 in #1095; neither is touched here.

## Proposed `design-code.md` text (not edited by this change)

For the PR block (D22), replacing the last sentence of "Short link list": "The homework row has no icon slot: title (accent, weight 600, underlined; the link's hit area is the whole row, focus ring inset), course and due line stacked at the left, `StatusBadge` at the right, top aligned; the row hovers as the other link rows."

## Risks / Trade-offs

- The titles of web-homework R11-S3 ("is called Untitled homework") and R11-S8 ("A row is not a link") are stale: their bodies say the opposite now and are what counts. `openspec validate --strict` refuses a MODIFIED requirement whose scenario title changes (it reads it as a dropped scenario), as `ui-student-homework-list` found for web-client R36. The test titles carry the ID and may describe the new behaviour.
- Leaving the page loses unsaved answers without a warning (D5).
- A label-pictures item stays interactive, also on review, and saves nothing until #1098 (D15).
- `NO_ATTEMPTS_LEFT` shows the lock line until #596 (D18).
- A save pressed just before the send can lose the race and be refused; the confirmation counts it as unsaved.
- A re-read that started before a save finished can show that item's older result until the next read; the typed value is unaffected.

## Migration Plan

None: no data or API change. Rollback is a revert of the PR.

## UI design

### Screens touched

- New: `/student/homework/:homeworkId`.
- Changed: `/student/homework` (row link, untitled title).

### Layout (desktop and 360 px)

```
Desktop 1280, main 59rem and wider
+------+-------------------------------------------+------------------+
| rail |  Back: Homework                           | Your answers     |
|      |  Week 1                                   |  1 (v) Answered  |
|      |  English B1 · Due March 20, 2026  (o) New |  2 (o) Not ans.  |
|      |  instruction                              |                  |
|      |  1   item title                           | When you send    |
|      |      ...inputs...                         |  Anna receives...|
|      |      [Save]  result, comment              |                  |
|      |  2   ...                                  |                  |
|      |-------------------------------------------|                  |
|      |  Answered: 1 of 2          [Send to Anna] |                  |
+------+-------------------------------------------+------------------+

360 px
+---------------------------------+
| < Homework / Week 1             |
| course, due, status             |
| instruction                     |
| 1  item ... [Save]              |
| 2  item ...                     |
|---------------------------------|
| Answered: 1 of 2                |
| [        Send to Anna         ] |  sticky, above the tab bar
|---------------------------------|
| [ v Your answers ]              |
| When you send                   |
+---------------------------------+
```

### Visual plan

Page `/student/homework/:homeworkId`, desktop (main 59rem and wider)
- Hierarchy: primary = the questions, then "Send to <teacher>" (the only primary button); secondary = title, status badge, due, teacher's comment; tertiary = panel, course name, counts.
- Layout: two areas. Left: white `--color-surface`, column `--reading-width` centred: BackLink, h1, meta line (course, due/overdue in words, `StatusBadge`), status line or banner, comment box, instruction (`--text-reading`, `pre-wrap`), questions, bar. Right: panel `--side-panel-now`, `--color-background`, divider, sticky, scrolls inside: h2 "Your answers", `ol` of number + state (icon, word) links, h2 "When you send".
- Question: grid of number column `--control-height` (number `--text-large` 600, tabular) and content; badge "To redo"/"Redone"/"Done"; item title, View, "Save" (secondary), result, verdict, comment, "Answer again". `--space-section` between questions.
- Bar: sticky bottom of the text column, surface, `--color-divider` top, `--space-group` padding, min `--action-bar-height`; counts left (`--text-small`, muted), button right; a long name wraps.
- Density: as the student lesson page. Tokens: only existing ones; no new token, radius or shadow.

Below 59rem and 360 px
- One column: title bar (back, parent "Homework"), meta, comment, instruction, questions (number column `--space-block`), bar, then the "Your answers" disclosure (secondary button, chevron, `aria-expanded`, `aria-controls`, closed at first) and "When you send".
- Bar below 64rem: above the tab bar (`--tabbar-occupied-height`), counts on their own line, button full width; document `scroll-padding-bottom` = measured bar + tab bar. No horizontal scroll; nothing truncated.

`/student/homework` list
- Row title: accent, 600, underlined; the hit area is the row; hover `--color-surface-sunken` (hover media only); focus ring inset; badge stays right. Untitled: "Homework of <date>".

### States per screen

- Loading: h1 "Homework", "Loading…"; no panel, no bar. Items and answers come in one read, so no empty input fills later.
- Load error or unusable response: alert and secondary "Try again" (busy keeps focus); success focuses the h1.
- 404: h1 "Homework", danger banner, link "Go to homework".
- Zero items: head and comment, muted text; no panel, no bar.
- `new`: editable. `returned`: neutral banner, comment box above the instruction, `redo` editable and badged, `done` read-only and badged.
- `on review`: status line (`tabindex="-1"`, `role="status"`), controls disabled, no Save, no bar, no comment box; panel without "When you send".
- `completed`: as on review, success badge, comment box.
- Closed item: `lock`, muted "Not available now", lesson name; no controls.
- Saving: button "Saving…", width kept. Refused because sent elsewhere: the frame's locked line takes focus, then the page status updates and the bar goes.
- Unsupported type: "This item cannot be shown yet."
- Confirmation: title, body, unanswered line (n>0), unsaved line (k>0); "Keep editing" (first focus), "Send" (primary, "Sending…"); failure banner under the buttons; stacked buttons below 64rem.
- Session end: existing 401 behaviour; unsaved input is lost.
- Overdue: the list's words, weight 600; sending stays allowed.

### Copy

Reused: `homework.status.*`, `studentHomework.due|overdue`, `homeworkDialog.untitled`, `studentLesson.*` (result, review with `commentOn` for `reviewComment`, locked, restart, errors, unsupported), `ui.loading`, `ui.tryAgain`, `rail.homework`. New, namespace `homeworkPage.*`; Russian one-letter words take U+00A0.

| Key | en | ru |
|---|---|---|
| `back` | Back: Homework | Назад: Задания |
| `question` | Question {{number}} | Вопрос {{number}} |
| `answers` | Your answers | Ваши ответы |
| `whenSend.title` | When you send | Когда вы отправите |
| `whenSend.body` | {{name}} receives your saved answers. You cannot change them until the homework is returned. | {{name}} получит сохранённые ответы. Изменить их можно будет только после возврата задания. |
| `state.answered` | Answered | Есть ответ |
| `state.notAnswered` | Not answered | Нет ответа |
| `state.notSaved` | Not saved | Не сохранено |
| `state.toRedo` | To redo | Переделать |
| `state.redone` | Redone | Переделано |
| `state.done` | Done | Принято |
| `state.closed` | Not available now | Сейчас недоступно |
| `lesson` | Lesson: {{title}} | Урок: {{title}} |
| `progress` | Answered: {{done}} of {{total}} | Отвечено: {{done}} из {{total}} |
| `unsavedCount` | Not saved: {{count, number}} | Не сохранено: {{count, number}} |
| `save` | Save | Сохранить |
| `saving` | Saving… | Сохранение… |
| `send` | Send to {{name}} | Отправить: {{name}} |
| `sending` | Sending… | Отправка… |
| `confirm.title` | Send the homework? | Отправить задание? |
| `confirm.body` | After you send it, you cannot change your answers until the homework is returned. | После отправки ответы нельзя изменить, пока задание не вернут. |
| `confirm.unanswered_one` | {{count, number}} question has no answer. | Без ответа остался {{count, number}} вопрос. |
| `confirm.unanswered_few` | | Без ответа остались {{count, number}} вопроса. |
| `confirm.unanswered_many` | | Без ответа осталось {{count, number}} вопросов. |
| `confirm.unanswered_other` | {{count, number}} questions have no answer. | Без ответа осталось {{count, number}} вопроса. |
| `confirm.unsaved_one` | {{count, number}} answer is not saved and will not be sent. | {{count, number}} ответ не сохранён и не будет отправлен. |
| `confirm.unsaved_few` | | {{count, number}} ответа не сохранены и не будут отправлены. |
| `confirm.unsaved_many` | | {{count, number}} ответов не сохранены и не будут отправлены. |
| `confirm.unsaved_other` | {{count, number}} answers are not saved and will not be sent. | {{count, number}} ответа не сохранены и не будут отправлены. |
| `confirm.keep` | Keep editing | Продолжить |
| `confirm.send` | Send | Отправить |
| `sendFailed` | The homework could not be sent. Try again. | Не удалось отправить задание. Попробуйте ещё раз. |
| `sent` | Homework sent. | Задание отправлено. |
| `alreadySent` | This homework was already sent. | Это задание уже отправлено. |
| `onReview` | Sent for review. You cannot change your answers now. | Отправлено на проверку. Сейчас ответы изменить нельзя. |
| `returned` | Returned to you. Redo the marked questions and send the homework again. | Задание вернули. Переделайте отмеченные вопросы и отправьте снова. |
| `completed` | Completed. Your answers can no longer be changed. | Задание выполнено. Ответы изменить уже нельзя. |
| `notFound` | This homework is not available. It may have been deleted. | Это задание недоступно. Возможно, его удалили. |
| `toList` | Go to homework | К заданиям |
| `loadFailed` | The homework could not be loaded. | Не удалось загрузить задание. |
| `empty` | This homework has no questions to show. | В этом задании нет вопросов для показа. |

### A11y (focus order, keyboard, aria-*)

- Back: title bar button "Back: Homework" below 64rem, `BackLink` from 64rem. While loading the h1 reads "Homework".
- Each item has an h2 "Question n" (the word visually hidden, the number shown), so an item's h3 title skips no level.
- Panel link: `<a href="#question-n">`, `preventDefault`, focus the number heading (`tabindex="-1"`) and scroll it into view, as the skip link does.
- Send success: focus the status line, never `<body>`; failure: focus stays on the dialog's "Send".
- Tab order at every width: items, bar, then the panel (one DOM).
- Disclosure: `aria-expanded`, `aria-controls`. Status is icon plus word; icons are `aria-hidden`.
- Item content carries the course's `lang`.

### Components and tokens

Reused: `LessonItemView`, the registry, `AnswerFrame`, `ResultLine`, `TeacherComment`, `Dialog`/`DialogActions`, `StatusBadge` and `STATUS`, `ErrorWithRetry`, `LiveStatus`, `TitleBar`, `BackLink`, `FrameBanner`, `formatCalendarDate`, `isBeforeToday`. New in `src/ui`: the two-column layout, the question frame, the panel with disclosure, the homework bar, the link form of the homework row. `TitleBar`'s `.reading` margin assumes a centred column, so it does not sit in an off-centre grid column (check at 960-1000 px). Tokens: existing only (`--side-panel-min/max/now`, `--action-bar-height`, `--reading-width`); none new.

### Live-check items

- `/student/homework/<id>`, student, en and ru, 360 and 320 px, `new` with a long title and teacher name: bar wraps, nothing under the bars, no horizontal scroll (phone width is not shot).
- Same route, student, ru, 1024 px and 960 px: panel breakpoint and title bar with the panel beside (width not shot).
- Same route, student, 1920 px: white space around the text (width not shot).
- Same route, student, en, real iOS Safari: virtual keyboard with the sticky bar (no emulation).
- Same route, student, keyboard and VoiceOver: panel link focus, disclosure, dialog, announcement after send (assistive technology).
- Same route, student, `new` with a voice and a photo item: record/upload, then Save, then Send (real microphone and camera).
- `/student/homework`, student, ru, 360 px: row link hit area and wrap (width and locale).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.
- "The text column is `--reading-width`, centred in a white reading area, `--text-reading` on `--line-height-reading`; headings `--text-large`" (`design-code.md#Components/Lesson and homework (student)`)
- "Side panel: ... homework: the question list ('Your answers': number, state, link to the question) and 'When you send'. It sits beside the text from a main width of `59rem` ... at `--side-panel-now` wide ..., with a left divider and the page background; it is sticky and scrolls inside. Below `59rem` it moves below the text; on a homework page 'Your answers' then folds behind a disclosure button" (same)
- "questions in a grid `--space-section` apart: a number column of `--control-height` (`--space-block` on phones) with the number in `--text-large` 600" ... "Result lines are icon + word" (same)
- "Action bar: sticky at the bottom of the text area (above the tab bar on phones), a divider on top, progress and the saved note on the left, 'Send to Anna' (primary, text only) on the right." (same)
- "the `main` element must not read them itself" (`--list-gutter`, `--side-panel-now`) (`design-code.md#Tokens/Layout`)
- "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with `scroll-padding-bottom`, at every width and pointer type (WCAG 2.4.11)." (`design-code.md#Accessibility`)
- "`aria-expanded` and `aria-controls` on every disclosure (... 'Your answers' ...)." (same)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" (same)
- "Primary: accent fill ...; one primary per group. ... Danger ... only for the destructive confirmation inside a dialog." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form..., `aria-busy='true'`, and its width does not change" (`design-code.md#States`)
- "A confirmation's body text is `--color-text` and is the dialog's description ... Its request error is a banner under the footer buttons"; "The safe choice comes first"; "First focus ... to the safe choice when there are no fields." (`design-code.md#Components/Dialog`)
- "Error banners are `role='alert'`; success and neutral banners are `role='status'`." (`design-code.md#Components/Banner`)
- "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... Tones: neutral, success, danger" (`design-code.md#Components/Badge`)
- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- "The homework row has no icon slot: title (`--weight-strong`, `--color-text`), course and due line stacked at the left, `StatusBadge` at the right ... a plain non-link row until #495." (`design-code.md#Components/Short link list`; this change replaces it with a link row, see "Proposed `design-code.md` text")
- "A name stays in the base case through a colon form"; "a one-letter word is followed by a non-breaking space"; "Always write ё" (`design-code.md#Copy and languages`)
- "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language" (`design-code.md#Accessibility`)
- "Buttons never touch fields, cards or each other" (`design-code.md#Space and shape`)
- "An action keeps the same name through the whole flow" (`frontend-design-copy.md#Writing in the interface`)
- "Empty states are text plus a `src/ui/` action, with no image assets" (`project-rules.md#Resolved conflicts`, C14)
- "Warn before navigation with unsaved changes" (`checklist.md#Forms`; not done here, D5)
- "Does DOM and focus order still agree with the visual order?" (`visual-layout.md#Layout assessment`)

### Shot list

Desktop 1280x800.

Full screens:
1. `new`, two questions saved with results, panel and bar (the main screen).
2. `returned` with comment, a `redo`, a `done` and a closed item (R15).
3. `on review` read-only (R14 result).
4. Confirmation dialog with unanswered items over the page (the decision point).
5. `/student/homework` list with links and an untitled row, plus a "before" (the look changes).

Crops: panel states; a closed item; bar with "Not saved"; dialog with a send failure; load error; 404; a list row with keyboard focus.
