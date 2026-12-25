# Design

## Context

Since `answers` R21 and R22 every answer read (R8, R9 and the homework reads) carries
`previous`: `null` or `{result, checkedAt, comment, commentedAt, answerSubmittedAt}`, all
nullable except `answerSubmittedAt`. No frontend type has it. Decisions: proposal.md
"Clarifications" (E1-E3, D1-D13). Scenario IDs below are `web-course-students` (CS) and
`web-student-content` (SC). No new dependency, no Flyway migration, no backend change.

## Data and reuse

- A `PreviousReview` type and one tolerant reader in `api/`, used by `toResult`
  (`api/studentResults.ts`) and `readStoredAnswer` (`api/studentLessons.ts`), which the homework
  reads also go through. The field `previous: PreviousReview | null` is required. A value that
  is not an object is `null`; a part of the wrong type is `null`.
- `ui/EarlierCheck.tsx` with a CSS module (D1): takes `previous` and the audience (which picks
  the title); renders nothing when `previous` is null or has neither a `result` of `correct` or
  `wrong` nor a non-blank string `comment`. Dates go through `formatLongDate`; an unreadable
  date drops its line or part. It imports no page code.
- Teacher: `AnswerReview` gets a `previous` prop and renders the block as its first child,
  before the verdict buttons (D2). `StudentResultsPage` and `TeacherHomeworkReviewPage` only
  pass the prop. An unanswered homework item renders no `AnswerReview`, so no block.
- Student: `AnswerFrame` renders it as the last child of the `.result` block, after
  `TeacherComment`, from `shown.previous`; the partial block (failed re-read) has none (D7). The
  send's re-read and the restart's 204 already replace or clear `shown`.
- SC R5 is MODIFIED in its requirement sentence only: the once-only result is the current one,
  and the earlier check of SC R14 is not counted. No code follows from it.
- A verdict or comment write never changes `previous` (`answers` R21); nothing new is read.
- Restart dialogs (D8): `RestartDialog`'s `body` list gets one more key per kind.
- Focus fix (D10), `StudentResultsPage.tsx`: `beforeApply` also stores
  `document.activeElement`; in the layout effect, after the `scrollBy` step, if the active
  element changed and is not `<body>`, call
  `activeElement.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })`. `nearest` does
  nothing when it is already visible, so CS R9-S9 holds. The child effects of `AnswerReview`
  have moved focus before this effect runs. `TeacherHomeworkReviewPage` keeps no row in place
  and needs no change.

## UI design

### Screens touched

Teacher results page (`/teacher/courses/:c/students/:s/lessons/:l`), teacher homework review
page (`.../homework/:h`), student lesson page (`/student/courses/:c/lessons/:l`), student
homework page (`/student/homework/:h`), and the two restart dialogs of the student pages.

### Layout (desktop and 360 px)

One column block: top edge a `--color-divider` line, then title, sent line, verdict line,
comment label and comment text. At 360 and 320 px it is the same column; text wraps, nothing
stands side by side, no indent beyond the existing result offset.

```
teacher row                        student result block
  Title (h2)                         [item changed note]
  Waiting for the teacher            [Result of your previous answer]
  answer                             Waiting for the teacher
  ----------------------------       rows, current comment box
  Earlier check                      ----------------------------
  For the answer sent <date>         Earlier check by your teacher
  (x) Not correct  Checked on <date> For the answer sent <date>
  Comment from <date>                (x) Not correct  Checked on <date>
  comment text                       Comment from <date>
  [Mark correct] [Mark not correct]  comment text
  [Add comment]                    [Answer again]
```

### States per screen

Teacher, results page:

- Waiting after a resubmit: h2, "Waiting for the teacher", answer, earlier check, verdict
  buttons, comment control.
- Reviewed again: h2, current result, answer, earlier check, verdict buttons, current comment
  box. One added block per row, only with `previous`.
- `previous` null or nothing to show: unchanged. Loading, error, empty: unchanged (the block is
  part of the read). Pending and alerts: unchanged.

Teacher, homework review: the same order; "Done" and "Send back" stay after `AnswerReview`. An
unanswered item has none.

Student, lesson:

- Result block: item-changed note, previous-answer line, result line, rows, current comment box,
  earlier check; then "Answer again".
- Right after a resubmit: "Waiting for the teacher", then the earlier check. While sending: the
  block stays under `aria-busy`, no dimming. Partial result (re-read failed): none.
- Typed unsent change: the block stays (D6).
- Restart dialogs: the existing paragraph, then the new one, the same tone as other dialog body
  text; buttons unchanged.

Student, homework: as the lesson; the same for redo, locked, done, on-review and completed
items. A closed item has no frame and no block. No disabled or success state of its own: the
block has no control.

### Copy

Keys are new. `ru` has U+00A0 after the one-letter «К».

| Key | en | ru |
|---|---|---|
| `earlierCheck.title` | Earlier check | Прежняя проверка |
| `earlierCheck.titleStudent` | Earlier check by your teacher | Прежняя проверка учителя |
| `earlierCheck.sent` | For the answer sent {{date}} | К\u00a0ответу, отправленному {{date}} |
| `earlierCheck.checkedOn` | Checked on {{date}} | Проверено: {{date}} |
| `earlierCheck.commentOn` | Comment from {{date}} | Комментарий от {{date}} |
| `earlierCheck.comment` | Comment | Комментарий |
| `studentLesson.restart.item.earlier` | Any earlier check by your teacher will be removed too. | Прежняя проверка учителя, если она есть, тоже будет удалена. |
| `studentLesson.restart.lesson.earlier` | Any earlier check of a removed answer will be removed too. | Прежняя проверка удаляемого ответа, если она есть, тоже будет удалена. |

The lesson sentence names "a removed answer" because the paragraph before it ends with the kept
homework answers. The verdict words are the existing `studentLesson.result.correct` and `.wrong`
(D4). The verdict has no date of its own: without a readable `checkedAt` the word stands alone.

### a11y

- `div role="group"` with `aria-labelledby` the title `p`; no heading element, no `tabindex`, no
  live region (D3). The existing status announces the result word only; teacher rows keep
  "Saved." only.
- DOM order equals visual order. The Tab order of every page is unchanged.
- Icons are `aria-hidden`, as in `ResultLine`; the verdict is icon and word, never colour alone.
- A long comment is whole, `white-space: pre-wrap`, `overflow-wrap: anywhere`,
  `max-inline-size: 50ch`, plain text, no `lang`.
- Dates are long dates in the browser's time zone and the UI language.
- Focus: CS R9-S11 (WCAG 2.4.7, 2.4.11); the block itself takes no focus.

### Components and tokens

- New: `ui/EarlierCheck.tsx` and its CSS module.
- Reused: `AnswerReview`, `AnswerFrame`, `RestartDialog`, `RightIcon` and `WrongIcon`,
  `formatLongDate`.
- Tokens, all existing: `--space-adjacent`, `--space-group`, `--space-inline`,
  `--border-width`, `--color-divider`, `--color-text-muted`, `--text-base`, `--line-height`,
  `--weight-strong`, `--icon-size`. New tokens: none.

### Visual plan

All screens. Primary: the current result line (tone colour, 600). Secondary: the current comment
(sunken box) and, for the teacher, the verdict buttons. Tertiary: the earlier check.

- Block: column, gap `--space-adjacent`; top edge `--border-width` solid `--color-divider`,
  `padding-block-start: --space-group`; no fill, no radius, no shadow, no side bar.
- Type: all `--text-base`, `--line-height`; title `--weight-strong`, everything
  `--color-text-muted`; comment text regular, muted, `pre-wrap`, `overflow-wrap: anywhere`,
  `max-inline-size: 50ch`.
- Verdict: `RightIcon` or `WrongIcon` at `--icon-size`, `--space-inline`, the word, then
  "Checked on <date>"; icon and word muted.

Note: in `AnswerReview.module.css` `.after > .commentArea ~ *` reorders later siblings; the block
stands before the comment area and is not affected.

### Live-check items

Accounts: a teacher and a student of a course with a free-text item and a homework; the student
answers, the teacher sets a verdict and a long comment (about 2000 characters, line breaks, a
60-letter word), the student answers again.

| Route | Account, locale | State | Why not a shot |
|---|---|---|---|
| results page | teacher, en and ru, 360 and 320 px | earlier check beside a current review | width and locale |
| homework review page | teacher, ru, 360 px | waiting after resubmit | width and locale |
| lesson page | student, en and ru, 360 and 320 px | long comment; after resubmit without reload | width, locale, live behaviour |
| homework page | student, ru, 360 px | returned `redo` item, save, block appears; bar covers nothing | width, WebKit |
| lesson page | student, ru, 320 px | both restart dialogs with the new sentence | width, locale |
| results page | teacher, en, Chrome, Firefox, Safari | CS R9-S9 (row stays put) and focus visible after a re-read removes "Try again" or a photo link | scroll cannot be proven in jsdom |
| lesson page | student, en, 200% zoom, VoiceOver | group name and reading order | zoom, assistive technology |

### Shot list

1280x800, desktop-chromium, UI `en` (other locales and phone widths are not shot: role rule and
zshots.md). Method: `.agents/zshots.md`.

1. `teacher-results-earlier.png`: full; waiting after resubmit (the main teacher state).
2. `teacher-homework-earlier.png`: full; the same on the homework review page.
3. `student-lesson-earlier.png`: full; after resubmit, verdict and comment kept.
4. `student-homework-earlier.png`: full; returned item saved again, `previous` with a verdict
   and no comment (the verdict-only state).
5. `teacher-row-both.png`: crop; current verdict and comment together with the earlier check (the
   confusable case).
6. `student-result-comment-only.png`: crop; `previous.result` null.
7. `student-restart-dialog.png`: crop; the item dialog with the new paragraph.
8. `before/student-restart-dialog.png`: crop; the only "before" of an existing look.
9. `student-result-both.png`: crop; a new verdict and comment box followed by the earlier check
   (the confusable case on the student side, SC R14-S3).
10. `student-lesson-restart-dialog.png`: crop; the lesson dialog with its new paragraph, whose
    wording differs from the item dialog's.
11. `student-result-typed-change.png`: crop; a typed, unsent change: "Result of your previous
    answer" and the earlier check in one block (D6, SC R14-S4).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (design-code.md#Direction)
- "No dead space" / "One accent ... never for status." (design-code.md#Direction)
- "`--color-text-muted` | secondary text, type icons, hints"; "`--color-divider` | dividers between rows, panes and bars" (design-code.md#Tokens/Colour)
- "Page text on surfaces, `--color-text` and `--color-text-muted` both pass 4.5:1" (design-code.md#Colour)
- "`--text-small` ... the smallest size ... student content is never small." (design-code.md#Type)
- "Labels are 600 at base size. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`." (design-code.md#Type)
- "One radius, one border width, one focus ring. A box is a surface fill plus a divider; a card is not wrapped around everything." (design-code.md#Space and shape)
- "`--space-adjacent` inside a thing ... `--space-group` inside a group ... Parents lay children out with `gap`; components do not carry outer margins." (design-code.md#Space and shape)
- "Shadow only on overlays" (design-code.md#Space and shape)
- "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)." (design-code.md#Components)
- "`right`, `wrong`, `clock` are answer results" (design-code.md#Buttons, icons and tooltips/Icons)
- "A confirmation's body text is `--color-text` and is the dialog's description (`aria-describedby`)"; "The safe choice comes first" (design-code.md#Components/Dialog)
- "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating." (design-code.md#Layout and screens)
- "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)."; "formal «вы» in lower case, neutral tone, sentence case" (design-code.md#Copy and languages)
- "Icons that carry no information are `aria-hidden`." (design-code.md#Accessibility)
- "UI copy goes through i18n ... sentence case, neutral tone."; "pages ... import no CSS and set no `className`" (project-rules.md#Base rules)
- "Secondary and tertiary elements quieter through size, weight or colour, not only through size?" (visual-criteria.md#1. Hierarchy)
- "Combine levers, don't multiply ... Labels are secondary" (refactoring-ui.md#1. Visual hierarchy)
- "Spacing between groups must exceed spacing within groups" (refactoring-ui.md#2. Spacing and sizing)
- "Don't truncate: body text, important information" (refactoring-ui-patterns.md#Text wrapping and truncation)
- "Headings hierarchical"; "Use semantic HTML ... before ARIA"; "User-generated content: anticipate short, average, and very long inputs" (checklist.md#Rules)
- "When an element receives keyboard focus, it must not be entirely hidden by other author-created content" (accessibility.md#Focus not obscured (2.4.11), new in 2.2)
- "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Live regions (4.1.3))

## Existing tests this change edits

Paths under `frontend/`.

| Test | Why |
|---|---|
| `src/api/studentResults.test.ts`, `src/api/studentLessons.test.ts` | the full expected objects get `previous: null` |
| `src/ui/AnswerFrame.test.tsx` (`storedAnswer` fixture) | the typed fixture gets `previous: null` |
| `src/items/photo-answer/Upload.test.tsx` (`stored` fixture) | the typed fixture gets `previous: null` (D14) |
| `src/confirmationDialogs.test.tsx`, `web-client` R50-S1 | both restart dialogs' descriptions have the second paragraph (D15) |
| `src/pages/StudentLessonPage.test.tsx`, R8-S2, R9-S2, R9-S5 | the dialogs have a second paragraph; checks are added |
| `e2e/studentVerdict.spec.ts`, R6-S9 | after the resubmit the earlier check shows the old comment (D9) |
| `e2e/studentResults.spec.ts`, R6-S6 | the fixture gets the real shape of `previous`, the checks follow D12 |

Where an e2e test of R8-S2, R9-S2 or R9-S5 asserts a whole dialog text, it is updated too.

## Engineer must look

- D3: the earlier verdict is muted, not in the success or danger tone of `design-code.md`
  "Components".
- D4: "Correct" / "Not correct", not the issue's and `design-code.md`'s "Not quite".
- D9: the e2e test of SC R6-S9 is edited without a run; its first run is on `main`.
- D10: the focus point of #580 is taken in and changes CS R9; visibility is proven only by the
  live check.
- D11: the #495 point ("Save" on a "To redo" item with a right answer) stays out.
- D12: CS R6-S6 changes, as it said that nothing of `previous` is shown.

## Risks

- The earlier verdict is read as the current one, and a teacher skips marking: title first,
  muted, no status colour, divider.
- Long rows (a 2000-character earlier comment and a current one) push the verdict buttons far
  down; no clipping is allowed.
- e2e edits are not run before the merge: a wrong one shows as a red `main`.

## Migration Plan

None: no Flyway migration, no backend or data change.
