# Design

## Context

See proposal.md "Why". `ui/AnswerFrame.tsx` renders the entry's `View`, one "Send", a banner, the lock line, a live region, the result block and "Answer again". It reads nothing about who checks an answer, and the result block is not tied to the typed value. Only free text, voice recording and photo answer are checked by the teacher (backend: the other types answer `correct` or `wrong` at once, `correct` only when every unit is right). The restore and retry effects put focus on the button, so a missing button would leave focus on `<body>`.

## Goals / Non-Goals

**Goals:** one derived "the answer is right" in the frame, for all types; small edits in `AnswerFrame.tsx` (#1103 changes it too).

**Non-Goals:** no `ViewProps` change, no API change, no new token, no dependency, no Flyway migration.

## Decisions

Numbers are those of proposal.md "Clarifications". 1-12 were decided by the main agent on the engineer's delegation; 13-20 the same, as details, each the option easiest to undo.

| # | Decision | Rejected | Undo |
|---|---|---|---|
| 1 | "Check" for auto-checked types, "Send" for teacher-checked ones (table under "Copy") | "Check" everywhere: nothing is checked at once for a teacher-checked type | one i18n key |
| 2 | Opt-in `teacherChecked?: true` on three entries, default auto-checked | a required field on every entry (19 edits); a lesson API field (a backend issue) | make the field required, or read an API field instead |
| 3 | Right = stored `correct`, not `itemChanged`, current body equals checked body; derived on each render | a "touched" flag that a restore does not clear; hiding also with `itemChanged` (the answer was checked against old content) | replace the derived value in one place |
| 4 | The same rule after a teacher's `correct` | `&& !entry.teacherChecked` | add that condition |
| 5 | A banner or unit errors keep the button | hiding it: "Try again" would stand with no button | drop the two conditions |
| 6 | `submit()` returns early while the button is hidden | relying on the missing button: a form with one text input still submits on Enter, using an attempt or getting a 409 | remove the guard |
| 7 | The stale result is marked, not hidden | hiding: it drops the teacher's comment and the right answers at the first keystroke and reverses R5-S6 | one condition on the same flag, delete one key |
| 8 | Focus stays on the input, else goes to the result line wrapper; one function for both effects | the first input (opens the phone keyboard, says nothing of the result) | change one target |
| 9 | Failure texts unchanged | `check*` variants of the banners | add the keys |
| 10 | Not rendered, no empty wrapper | disabled; reserved space | render disabled |
| 11 | MODIFY `web-student-content` R4, R5, R8 only, with a naming sentence in R4 | restating every type's scenarios (about 1,800 delta lines) | a later wording-only change |
| 12 | Rename tests of auto-checked types, negative asserts too | renaming only the failing ones: absence checks for "Send" would pass and test nothing | revert with the copy |
| 13 | R4-S21 wins over any scenario that expects the button after a result | restating R3-S15, R6-S8, R7-S3, R9-S7 and the type specs | restate them |
| 14 | With a failed re-read, the sent value and the `PUT` result are the checked pair, not `itemChanged` | keeping the button until the re-read succeeds | ignore the partial result in the derivation |
| 15 | A `pending: true` take never equals the checked answer | comparing bodies only: a second photo uploading beside an attached one could look unchanged | drop the condition in `sameAnswer` |
| 16 | No trimming or normalisation | copying the backend's normalisation, which the client cannot do; it errs towards showing the button | normalise inside `sameAnswer` |
| 17 | One pure helper `ui/sameAnswer.ts` | an inline comparison in the frame, or a second copy beside #1103's `isUnsaved` | inline it |
| 18 | During a send the old block and its `previousResult` line stay | removing the line at the press | hide the line while busy |
| 19 | After a 204 the button is there and takes focus | focus on the first input | change the dialog's `fallbackFocus` |
| 20 | A send in flight keeps the button | hiding it at the press: a send from the banner state would lose its busy button | drop the idle condition |

### Implementation notes

- The checked pair is `partial` with the value kept at its send (not the body: `sameAnswer` applies `answerBody` to both sides), else the stored entry (`shown`). A partial pair counts as not `itemChanged`, whatever the older `shown.itemChanged` says. Keep the checked answer itself in the frame, not only a boolean.
- The button is hidden only when idle: a send in flight keeps it (R4-S5), so a send from the banner state does not lose its busy button when the answer equals the checked one.
- The restore effect (after a send) and the retry effect call one focus function: the control of the `View` that had focus if it is still there and enabled, else the button if rendered, else the result line wrapper. The retry of the result passes no previous control (the one kept at the send is stale by then), so it goes to the button, else to the result line. Nothing moves when the student focused something else, also an input they went to while the retry was pending. `sendButton` also serves the restart dialog's `fallbackFocus`; after a 204 the button is mounted again before the dialog's passive cleanup reads the ref.
- The result line wrapper (`tabIndex={-1}`) holds `ResultLine` only, follows the pattern of the lock line, and leaves the live region as it is.
- `sameAnswer` has this signature and is the only comparison: `sameAnswer(entry, a, b)`.

### Existing tests that change

The label changes; no assertion is weakened. A negative assert for "Send" names "Check" for an auto-checked type, and both names for a type with no button.

- Unit (`frontend/src`): `pages/StudentLessonPage.test.tsx`; `items/dropdown`, `items/numeric`, `items/reorder`, `items/sort`, `items/test`, `items/true-false`, `items/wordBox` (their `Answer`, `StudentPage`, `Result` and `numeric/Send` tests that name the button); `items/matching` (`Marks`, `Result`, `StudentPage`); `i18n/busyLabels.test.ts` (adds `studentLesson.checking`).
- Absence checks written as `queryByRole('button', {name: /send/i})`, which would stay green and test nothing: `items/reorder/Preview.test.tsx`, `items/sort/Preview.test.tsx`, `items/wordBox/Preview.test.tsx`, `pages/LessonPreviewPage.test.tsx`. Each names both labels.
- E2E (`frontend/e2e`): `studentLesson`, `answerResultLayout`, `itemDropdownAnswer`, `itemMatchingAnswer`, `itemNumericAnswer`, `itemReorderAnswer`, `itemSortAnswer`, `itemTestAnswer`, `itemTrueFalseAnswer`, `itemWordBoxAnswer`, `itemReorder`, `itemSort`, `itemTrueFalse`, `itemWordBox`, `itemGapFill`, `itemLabelPictures`, `itemAudio`, `itemImage`, `itemLink`, `itemEmbed`, `itemVideo`, `studentResults` (where the line concerns an auto-checked type or a preview).
- Unchanged: the tests of free text, voice recording and photo answer, and `studentVerdict` where it names a teacher-checked item.
- A test that presses the button again after `correct`, or expects focus on it, changes to the new behaviour (R4-S22, R4-S26) with the same checks.

### Open pull requests

- #1103 (homework): changes `ui/AnswerFrame.tsx` and adds `AnswerFrame.test.tsx`, and has a private `isUnsaved` with the same comparison. Whoever merges second drops the duplicate and uses `sameAnswer`. It labels its button "Save"; hiding after a right answer applies to its homework page too (PR block "Decisions to check"). A homework item given back for a redo with a `correct` answer would have no "Save", so whichever PR merges second must decide it there.
- #1098 (picture labels): an auto-checked type, so its tests and spec need "Check"; whoever merges second renames.
- #1091, #1095, #1097: textual conflicts in `en.json` and `ru.json` at most.

### For the followers

Not designed here.

- #944: keep the checked answer itself in the frame (not only a boolean), so a unit can compare `value[i]`; put the note by the result line, which #944 keeps; do not add `ViewProps` now.
- #1051: put the focus fallback in one function used by both effects; do not add `preventScroll` or `focusUnmoved` here (#700). #699's `itemChanged` old picks are untouched.

## UI design

### Screens touched

The student lesson page, one answer frame. The lesson preview has no button and is unchanged.

### Layout (desktop and 360 px)

The button keeps its place and width rules: natural width from 64rem, full width below, `--space-block` above the row. With a right answer there is no row, and the result line starts `--space-block` under the `View`. The same order at 360 px; the previous-answer line wraps; no horizontal scroll.

### States per screen

- Unanswered or edited: the `View`, then "Check" (or "Send").
- Loading: the same button, busy "Checking…", width kept (`Button` `busyLabel`); the `View` disabled; the old result stays.
- Success (right): no button and no wrapper; the result line, then "Answer again".
- Wrong or waiting: the button, then the result block.
- Previous answer (edited after a check): the button, then the muted line first in the result block, the line, rows and comment unchanged. With the `itemChanged` note, that note only.
- Error: banner or unit errors as today, with the button.
- Disabled (held) and locked: as today.
- Empty: not applicable, an item with nothing typed shows the button.

### Copy (i18n keys and text)

| Key (`studentLesson.`) | en | ru |
|---|---|---|
| `check` | Check | Проверить |
| `checking` | Checking… | Проверка… |
| `previousResult` | Result of your previous answer | Результат предыдущего ответа |
| `send`, `sending` | unchanged | unchanged |

### A11y

Tab order without the button: the inputs, then "Answer again". The result line wrapper is focusable by script only (`tabindex="-1"`, global `:focus-visible` ring, `scroll-margin-block: var(--space-inline)`). The previous-answer line has no role and is not a live region. The live region still says the result word after a send. Enter in a one-gap item while the button is hidden sends nothing.

### Components and tokens

Reused: `ui/Button`, `ui/ResultLine`, `ui/LiveStatus`, the global focus ring. Tokens, all existing: `--space-block`, `--space-inline`, `--color-text-muted`, `--text-base`. New tokens: none. New components: none.

### Visual plan

- Unanswered or edited. Hierarchy: the `View`, then the primary "Check" or "Send". Tokens and layout as today. Density unchanged.
- Checking. Same button, busy, width reserved; `View` disabled; old result kept.
- Right. Primary: the `View` and the result line (`--color-success-text`, icon and word); tertiary: "Answer again" (muted). The result line starts `--space-block` under the `View` (`.result` margin plus the form gap). Less dense than today by one row.
- Wrong or waiting. As today.
- Previous answer. The button back, primary. Result block: first a muted line (`--color-text-muted`, `--text-base`), then line, rows and comment in full colour.
- Focus. Ring on the result line wrapper; no tab stop.
- 360 px. Same order; the note wraps («Результат предыдущего ответа» if needed); no horizontal scroll.

### Live-check items

- `/student/courses/:c/lessons/:l`, student, `en` and `ru`, 360 and 320 px: the right, previous-answer and wrong states.
- Same route, student, Safari on macOS and iOS: click or tap "Check" to a right answer; focus not on `<body>`, no jump, the keyboard stays closed.
- Same route, VoiceOver: the result is heard once or twice, never silent.
- Same route, a one-gap item, Enter after a right answer: nothing is sent (also an e2e assertion).
- Same route, a voice and a photo item with a teacher's `correct`: "Send" hidden, returns on a new take (needs uploads).
- Same route at 200% zoom.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change".
- `design-code.md#States`: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "nothing is restored when the person moved focus to another control during the request".
- `design-code.md#Accessibility`: "Every sticky or fixed bottom bar ... reserves its height ... with `scroll-padding-bottom` ... (WCAG 2.4.11)."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill, on-accent text; one primary per group." and "A full-width variant exists for phones."
- `design-code.md#Colour`: "The accent is for actions and place, never for status. Success is green and danger is red".
- `design-code.md#Direction`: "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Space and shape`: "Parents lay children out with `gap`; components do not carry outer margins."
- `design-code.md#Components/Lesson and homework (student)`: "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)."
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; "action buttons are verbs in the infinitive"; "A busy label on a button is a noun too"; "Always write ё".
- `design-code.md#Layout and screens`: "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- `frontend-design-copy.md#Writing in the interface`: "A button says exactly what happens when it is used"; "An action keeps the same name through the whole flow".
- `project-rules.md#Base rules`: "Buttons never touch fields, cards or each other."; tokens only (C3); no key handlers on a `<button>` (C7).
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- `checklist.md#Accessibility`: "Async updates (toasts, validation) need `aria-live="polite"`".

### Shot list (1280x800)

1. Full: a lesson with a right gap fill (no button), a wrong one and an unanswered one: the main change.
2. Full: the same items after editing a checked answer: the previous-answer line.
3. Full: a free-text item waiting for the teacher with "Send" beside an auto-checked item with "Check": the two labels.
4. Crop: busy "Checking…".
5. Crop: the focus ring on the result line after a keyboard check.
6. Crop "before": today's right result with "Send", and today's edited answer over "Not correct": the look changes.
7. Crop: a partial `correct` (stubbed `PUT` 200 and a failed re-read): the result word, the "could not be loaded" text, "Try again", no submit button.
8. Crop: busy "Checking…" above the old result block with its previous-answer line.

## Risks / Trade-offs

- [With `maxAttempts`, edit and "Check" after a right answer is refused and shown as the homework lock] → exists today; #596.
- [An answer that differs only by a space, or a re-uploaded equal file, shows the button] → accepted (decision 16).
- [Sorting: a chip moved out and back can change the order and so "differ"] → harmless, the rows follow that order.
- [After a slow check, focusing the result line can scroll the student back] → same class as today's button focus; #700.
- [A screen reader may say the result twice] → accepted (decision 8); live-check item.
- [Older item type specs say "Send"] → the naming sentence of R4.

## Migration Plan

Static files only; rollback by reverting the PR.
